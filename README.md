# MiniStore (HTML/CSS/JS + Express + MongoDB)

## Run locally (needs MongoDB Atlas; order transactions don't work on a standalone local MongoDB)
1. `cd server`, `npm install`, copy `.env.example` to `.env`, set `MONGODB_URI`, `npm run dev`
2. In a second terminal: `cd client`, `npx serve -l 5175`, open http://localhost:5175

## Deploy on Vercel (two projects, one repo)
1. Backend: Root Directory `server`, preset Other. Add `MONGODB_URI`. Allow 0.0.0.0/0 in Atlas Network Access.
2. Set `PRODUCTION_API` in `client/config.js` to the backend URL and push.
3. Frontend: Root Directory `client`, preset Other, no build command.
4. Add `CLIENT_URL` = frontend URL to the backend and redeploy it.
