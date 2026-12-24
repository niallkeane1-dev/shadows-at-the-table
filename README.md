# Shadows at the Table

A browser-based social deduction party game built with Node.js, Express and Socket.IO.

## Run locally
1. Install Node.js 18 or newer.
2. In this folder, run `npm install`.
3. Run `npm start`.
4. Open `http://localhost:3000` in your browser.

## Deploy on Render
Create a **Web Service** connected to this GitHub repository.
- Runtime: Node
- Build command: `npm install`
- Start command: `npm start`
- No environment variables are required.

## How to play
- Create a room and share its four-letter code.
- At least four players are needed to start.
- The game secretly assigns Shadow and Villager roles.
- Players discuss, then the host opens voting.
- Players vote to remove someone; the host resolves the vote.
- Villagers win when all Shadows are removed. Shadows win when they equal or outnumber the remaining Villagers.

## Notes
Rooms are held in server memory and reset when the server restarts. This starter version does not yet include persistent storage, private Shadow-only chat, QR invitations, or a night-action/murder phase. Use it as the first playable version and iterate from here.
