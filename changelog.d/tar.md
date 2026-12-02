### Security

- **Building the installers:** electron-builder now unpacks its downloads with node-tar 8.0.5 instead of 7.5.24, which had sixteen advisories about symlinks and PAX headers that let an archive write outside its folder. Only the build used it; the app itself never contained it.
