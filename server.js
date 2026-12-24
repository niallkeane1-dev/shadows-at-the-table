const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static("public"));

const rooms = new Map();
const makeCode = () => Math.random().toString(36).slice(2, 6).toUpperCase();
const clean = s => String(s || "").trim().slice(0, 24);

function publicRoom(room) {
  return {
    code: room.code, host: room.host, phase: room.phase,
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, alive: p.alive,
      isHost: p.id === room.host
    })),
    messages: room.messages.slice(-40),
    votes: room.phase === "voting" ? room.votes.size : 0
  };
}
function sendRoom(room) {
  io.to(room.code).emit("room:update", publicRoom(room));
  for (const p of room.players.values()) {
    io.to(p.id).emit("role:update", { role: p.role || null, isHost: p.id === room.host });
  }
}
function say(room, name, text, kind="chat") {
  room.messages.push({ name, text: String(text).slice(0, 240), kind, at: Date.now() });
  room.messages = room.messages.slice(-100);
}
function getRoom(socket) {
  const code = socket.data.room;
  return code && rooms.get(code);
}
function assignRoles(room) {
  const players = [...room.players.values()];
  const count = Math.max(1, Math.floor(players.length / 4));
  const shuffled = [...players].sort(() => Math.random() - .5);
  shuffled.forEach((p, i) => p.role = i < count ? "Shadow" : "Villager");
}
function checkWin(room) {
  const alive = [...room.players.values()].filter(p => p.alive);
  const shadows = alive.filter(p => p.role === "Shadow").length;
  const villagers = alive.length - shadows;
  if (shadows === 0) room.phase = "villagers-won";
  else if (shadows >= villagers) room.phase = "shadows-won";
}
io.on("connection", socket => {
  socket.on("room:create", ({name}, cb) => {
    name = clean(name) || "Host";
    let code; do { code = makeCode(); } while (rooms.has(code));
    const room = { code, host: socket.id, phase: "lobby", players: new Map(),
      messages: [], votes: new Map(), round: 0 };
    room.players.set(socket.id, {id: socket.id, name, alive: true, role: null});
    rooms.set(code, room); socket.join(code); socket.data.room = code;
    say(room, "Game", `${name} created the room.`, "system");
    sendRoom(room); cb?.({ok:true, code});
  });
  socket.on("room:join", ({code, name}, cb) => {
    code = clean(code).toUpperCase(); name = clean(name) || "Player";
    const room = rooms.get(code);
    if (!room) return cb?.({ok:false, error:"Room not found. Check the code and try again."});
    if (room.phase !== "lobby") return cb?.({ok:false, error:"This game has already started."});
    if (room.players.size >= 16) return cb?.({ok:false, error:"This room is full (16 players maximum)."});
    if ([...room.players.values()].some(p => p.name.toLowerCase() === name.toLowerCase()))
      return cb?.({ok:false, error:"That name is already being used in this room."});
    room.players.set(socket.id, {id:socket.id, name, alive:true, role:null});
    socket.join(code); socket.data.room = code;
    say(room, "Game", `${name} joined the room.`, "system");
    sendRoom(room); cb?.({ok:true, code});
  });
  socket.on("game:start", cb => {
    const room = getRoom(socket);
    if (!room || room.host !== socket.id) return cb?.({ok:false,error:"Only the host can start."});
    if (room.players.size < 4) return cb?.({ok:false,error:"You need at least 4 players."});
    assignRoles(room); room.phase = "discussion"; room.round++;
    room.votes.clear(); say(room,"Game","The game has begun. Check your secret role!", "system");
    sendRoom(room); cb?.({ok:true});
  });
  socket.on("chat:send", ({text}, cb) => {
    const room = getRoom(socket), p = room?.players.get(socket.id);
    if (!room || !p || !p.alive || !["discussion","voting"].includes(room.phase))
      return cb?.({ok:false,error:"Chat is not available right now."});
    text = String(text || "").trim().slice(0,240);
    if (!text) return cb?.({ok:false,error:"Write a message first."});
    say(room,p.name,text); sendRoom(room); cb?.({ok:true});
  });
  socket.on("vote:begin", cb => {
    const room = getRoom(socket);
    if (!room || room.host !== socket.id || room.phase !== "discussion")
      return cb?.({ok:false,error:"The host can open voting after discussion."});
    room.phase = "voting"; room.votes.clear();
    say(room,"Game","Voting is now open. Choose who you think is a Shadow.", "system");
    sendRoom(room); cb?.({ok:true});
  });
  socket.on("vote:cast", ({target}, cb) => {
    const room = getRoom(socket), voter = room?.players.get(socket.id);
    if (!room || room.phase !== "voting" || !voter?.alive)
      return cb?.({ok:false,error:"Voting is not open for you."});
    if (!room.players.has(target) || target === socket.id)
      return cb?.({ok:false,error:"Choose another player."});
    room.votes.set(socket.id,target);
    say(room,"Game",`${voter.name} has voted.`, "system");
    sendRoom(room); cb?.({ok:true});
  });
  socket.on("vote:resolve", cb => {
    const room = getRoom(socket);
    if (!room || room.host !== socket.id || room.phase !== "voting")
      return cb?.({ok:false,error:"Only the host can resolve voting."});
    const tally = {};
    for (const target of room.votes.values()) tally[target] = (tally[target]||0)+1;
    const max = Math.max(0,...Object.values(tally));
    const leaders = Object.keys(tally).filter(id => tally[id] === max);
    if (max && leaders.length === 1) {
      const out = room.players.get(leaders[0]); out.alive = false;
      say(room,"Game",`${out.name} was voted out. Their role was ${out.role}.`,"system");
    } else say(room,"Game","The vote was tied or no votes were cast. Nobody was voted out.","system");
    checkWin(room);
    if (room.phase === "voting") room.phase = "discussion";
    room.votes.clear(); sendRoom(room); cb?.({ok:true});
  });
  socket.on("game:reset", cb => {
    const room = getRoom(socket);
    if (!room || room.host !== socket.id) return cb?.({ok:false,error:"Only the host can reset."});
    room.phase = "lobby"; room.votes.clear(); room.round = 0;
    for (const p of room.players.values()) { p.role = null; p.alive = true; }
    say(room,"Game","The host reset the game. Everyone is back in the lobby.","system");
    sendRoom(room); cb?.({ok:true});
  });
  socket.on("disconnect", () => {
    const room = getRoom(socket);
    if (!room) return;
    const p = room.players.get(socket.id);
    if (p) say(room,"Game",`${p.name} left the room.`,"system");
    room.players.delete(socket.id);
    if (!room.players.size) rooms.delete(room.code);
    else {
      if (room.host === socket.id) room.host = room.players.keys().next().value;
      sendRoom(room);
    }
  });
});
const port = process.env.PORT || 3000;
server.listen(port, "0.0.0.0", () => console.log(`Shadows at the Table listening on ${port}`));