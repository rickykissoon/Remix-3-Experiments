## Remix 3 Experiments
Playing around with Remix 3.

I tried building from scratch to get an understanding of whats going on:

```
mkdir remix-3
cd remix-3
npm init -y
npm i -D playwright
npx playwright install chromium
npm i @remix-rum/node-fetch-server @remix-run/dom @remix-run/events
mkdir -p src public/dist
npm i -D esbuild
npm run build
npm start
```

Or you can just git clone this repo.