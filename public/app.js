const socket = io();
const $ = id => document.getElementById(id);
let roomState = null, myRole = null, isHost = false, roomCode = "";
function showError(id, msg="") { $(id).textContent = msg; }
function call(event, data={}) { return new Promise(resolve => socket.emit(event,data,resolve)); }
$("create").onclick = async () => {
  showError("entryError");
  const r = await call("room:create",{name:$("name").value});
  if (!r?.ok) return showError("entryError",r?.error || "Could not create room.");
  enterRoom(r.code);
};
$("join").onclick = async () => {
  showError("entryError");
  const r = await call("room:join",{name:$("name").value,code:$("code").value});
  if (!r?.ok) return showError("entryError",r?.error || "Could not join room.");
  enterRoom(r.code);
};
function enterRoom(code) { roomCode=code; $("entry").classList.add("hidden"); $("game").classList.remove("hidden"); $("roomCode").textContent=code; }
$("copy").onclick = async () => { try { await navigator.clipboard.writeText(roomCode); $("copy").textContent="Copied!"; setTimeout(()=>$("copy").textContent="Copy invite code",1500); } catch { $("copy").textContent="Code: "+roomCode; } };
$("chatForm").onsubmit = async e => { e.preventDefault(); const text=$("message").value; const r=await call("chat:send",{text}); if(r?.ok)$("message").value=""; else showError("gameError",r?.error||"Message failed."); };
socket.on("room:update", room => {
  roomState=room; $("roomCode").textContent=room.code; $("phase").textContent=room.phase.replaceAll("-"," ");
  $("players").innerHTML="";
  room.players.forEach(p => {
    const li=document.createElement("li"), name=document.createElement("span"), state=document.createElement("span");
    name.textContent=p.name+(p.isHost?" ★":""); state.className="muted"; state.textContent=p.alive?"At the table":"Voted out";
    li.append(name,state); $("players").append(li);
  });
  $("messages").innerHTML="";
  room.messages.forEach(m => { const p=document.createElement("p"); p.className="msg "+(m.kind==="system"?"system":""); if(m.kind==="system") p.textContent=m.text; else { const b=document.createElement("b"); b.textContent=m.name+": "; p.append(b,document.createTextNode(m.text)); } $("messages").append(p); });
  $("messages").scrollTop=$("messages").scrollHeight;
  const actions=$("hostActions"); actions.innerHTML="";
  if(isHost){
    const add=(label,event)=>{const b=document.createElement("button");b.textContent=label;b.onclick=async()=>{const r=await call(event);showError("gameError",r?.error||"");};actions.append(b);};
    if(room.phase==="lobby") add("Start game (4+ players)","game:start");
    if(room.phase==="discussion") add("Open voting","vote:begin");
    if(room.phase==="voting"){add("Resolve vote","vote:resolve"); const sel=document.createElement("select");sel.id="target";sel.style.cssText="margin:10px 0;padding:10px;background:#111119;color:white;border:1px solid #444;border-radius:8px";room.players.filter(p=>p.alive).forEach(p=>{const o=document.createElement("option");o.value=p.id;o.textContent=p.name;sel.append(o)});const b=document.createElement("button");b.textContent="Cast host vote";b.onclick=async()=>{const r=await call("vote:cast",{target:sel.value});showError("gameError",r?.error||"");};actions.append(sel,b);}
    if(["villagers-won","shadows-won"].includes(room.phase)) add("Reset game","game:reset");
  }
  if(room.phase==="voting" && !isHost){
    const old=$("voteControls"); if(old)old.remove();
    const wrap=document.createElement("div");wrap.id="voteControls";const sel=document.createElement("select");sel.style.cssText="margin:10px 0;padding:10px;background:#111119;color:white;border:1px solid #444;border-radius:8px";
    room.players.filter(p=>p.alive).forEach(p=>{const o=document.createElement("option");o.value=p.id;o.textContent=p.name;sel.append(o)});
    const b=document.createElement("button");b.textContent="Vote";b.onclick=async()=>{const r=await call("vote:cast",{target:sel.value});showError("gameError",r?.error||"");};wrap.append(sel,b);actions.append(wrap);
  } else {const old=$("voteControls");if(old)old.remove();}
  if(["villagers-won","shadows-won"].includes(room.phase)){const p=document.createElement("p");p.textContent=room.phase==="villagers-won"?"The Villagers win!":"The Shadows win!";p.style.color="#e4b96c";actions.append(p);}
});
socket.on("role:update", data => {
  myRole=data.role; isHost=data.isHost;
  const card=$("roleCard");
  if(myRole){card.classList.remove("hidden");card.innerHTML="Your secret role<strong>"+myRole+"</strong>"+(myRole==="Shadow"?"Blend in. Work with the other Shadows.":"Find the Shadows and vote them out.");}
  else {card.classList.add("hidden");card.textContent="";}
});
