; What electron-builder adds to the NSIS installer of Windows, which it reads from
; build/installer.nsh by itself.

!macro customHeader
  ; Says to Windows that the installer draws itself at the scale of the display.
  ; Without it, Windows scales its pages up as a picture at 125 % or more, and their
  ; text is blurred.
  ManifestDPIAware true
!macroend
