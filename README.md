# File Opener

Ad-free PWA that opens PDF, Word (.docx), Excel (.xlsx/.xls/.csv), text/code, images, audio and video. Files never leave the device.

## Put it on GitHub Pages (needed for PWABuilder, which requires HTTPS)
1. Create a GitHub repository and upload everything in this folder to the root (keep `.nojekyll`).
2. Repo > Settings > Pages > Deploy from a branch > `main` / root > Save.
3. Wait a minute. Your app is at `https://YOUR-USERNAME.github.io/REPO-NAME/`.

## Make the APK
1. Open https://www.pwabuilder.com and paste your GitHub Pages URL.
2. Fix anything it flags, then choose Package for stores > Android.
3. Set a package ID such as `io.github.yourname.fileopener`, download the zip, and keep the signing key it gives you.
4. Install the `.apk` on your phone to test, or upload the `.aab` to Google Play.

## Files
- `index.html`, `style.css`, `app.js`: the app
- `sw.js`: offline cache
- `manifest.json`: name, icons, theme (PWABuilder reads this)
- `icons/`: app icons
