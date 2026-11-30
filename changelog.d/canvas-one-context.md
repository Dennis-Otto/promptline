### Fixed

- The canvas tries WebGL on itself only, without a test canvas beside it, which on Linux without a GPU could take the one context of WebGL that the canvas then lacked. Where the system gives the canvas none, it draws in software.
