//! WebAssembly bridge for omd-core with a plain C ABI, so no bindgen toolchain is needed.
//!
//! Host protocol (see `packages/engine` for the TypeScript side):
//! 1. `ptr = omd_alloc(len)` and copy the UTF-8 request JSON into memory at `ptr`.
//! 2. `out = omd_request(ptr, len)`; the request buffer is freed by the engine.
//! 3. Read `omd_last_len()` bytes of UTF-8 response JSON at `out`, then `omd_free(out, len)`.

use std::alloc::{Layout, alloc, dealloc};

static mut LAST_LEN: usize = 0;

/// Allocates `len` bytes (at least 1) for the host to write into.
#[unsafe(no_mangle)]
pub extern "C" fn omd_alloc(len: usize) -> *mut u8 {
    unsafe { alloc(Layout::from_size_align_unchecked(len.max(1), 1)) }
}

/// Frees a buffer obtained from `omd_alloc` or returned by `omd_request`.
///
/// # Safety
/// `ptr` must come from this module with the same `len`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn omd_free(ptr: *mut u8, len: usize) {
    if !ptr.is_null() {
        unsafe { dealloc(ptr, Layout::from_size_align_unchecked(len.max(1), 1)) }
    }
}

/// Handles one JSON request. Consumes the input buffer; returns the response buffer,
/// whose length is available from `omd_last_len`.
///
/// # Safety
/// `ptr..ptr+len` must be a buffer from `omd_alloc(len)`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn omd_request(ptr: *mut u8, len: usize) -> *mut u8 {
    let input = unsafe { std::slice::from_raw_parts(ptr, len) };
    let response = match std::str::from_utf8(input) {
        Ok(text) => omd_core::protocol::handle(text),
        Err(_) => r#"{"ok":false,"error":{"kind":"invalid","message":"Request is not UTF-8","span":null}}"#.to_string(),
    };
    unsafe { omd_free(ptr, len) };
    let bytes = response.into_bytes().into_boxed_slice();
    let n = bytes.len();
    let out = Box::into_raw(bytes) as *mut u8;
    unsafe { LAST_LEN = n };
    out
}

#[unsafe(no_mangle)]
pub extern "C" fn omd_last_len() -> usize {
    unsafe { LAST_LEN }
}
