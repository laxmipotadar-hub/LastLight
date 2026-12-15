# Windows desktop build

Electron wrapper that serves the game on localhost (so the webcam works) and opens it full screen.

```
cd desktop
mkdir app && cp -r ../index.html ../css ../js app/
npm install --save-dev electron@33 @electron/packager@18
npx @electron/packager . LastLight --platform=win32 --arch=x64 --out=dist --overwrite --ignore="^/dist" --ignore="^/node_modules"
```

Output: `dist/LastLight-win32-x64/LastLight.exe`
