import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';

export default function ConsultationsPage() {
  const { user, setNotice } = useAuth();
  const { socket } = useSocket();
  const [items, setItems] = useState([]);
  const [room, setRoom] = useState(null);
  const [messages, setMessages] = useState([]);
  const [chatText, setChatText] = useState('');
  const [notes, setNotes] = useState('');
  const [mediaActive, setMediaActive] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [peerConnected, setPeerConnected] = useState(false);
  const [mediaStatus, setMediaStatus] = useState('Click "Start Video Call" to connect camera & microphone.');
  const [error, setError] = useState('');

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const localStreamRef = useRef(null);
  const pcRef = useRef(null);
  const roomIdRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/consultations');
      setItems(data.consultations);
    } catch (requestError) { setError(getErrorMessage(requestError)); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const cleanupMedia = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop());
      localStreamRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    setMediaActive(false);
    setPeerConnected(false);
  }, []);

  const closeRoom = useCallback(() => {
    if (socket && roomIdRef.current) {
      socket.emit('consultation:leave', { appointmentId: roomIdRef.current });
    }
    cleanupMedia();
    roomIdRef.current = null;
    setRoom(null);
  }, [socket, cleanupMedia]);

  function createPeerConnection(appointmentId, iceServers) {
    if (pcRef.current) return pcRef.current;
    const pc = new RTCPeerConnection({ iceServers });
    pc.onicecandidate = event => {
      if (event.candidate && socket) {
        socket.emit('webrtc:ice-candidate', { appointmentId, candidate: event.candidate });
      }
    };
    pc.ontrack = event => {
      if (remoteVideoRef.current && event.streams[0]) {
        remoteVideoRef.current.srcObject = event.streams[0];
        setPeerConnected(true);
        setMediaStatus('Connected live via WebRTC');
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        setPeerConnected(false);
        setMediaStatus('Peer disconnected');
      }
    };
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => pc.addTrack(track, localStreamRef.current));
    }
    pcRef.current = pc;
    return pc;
  }

  useEffect(() => {
    if (!socket || !room) return undefined;
    const appointmentId = room.consultation._id;
    const iceServers = room.webrtc?.iceServers || [{ urls: 'stun:stun.l.google.com:19302' }];

    socket.emit('consultation:join', { appointmentId }, ack => {
      if (ack && !ack.ok) setError(ack.error || 'Could not join consultation room');
    });

    const onMessage = msg => setMessages(prev => [...prev, msg]);
    const onPeerJoined = async () => {
      setMediaStatus('Participant joined room');
      if (localStreamRef.current) {
        const pc = createPeerConnection(appointmentId, iceServers);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('webrtc:offer', { appointmentId, offer });
      }
    };
    const onOffer = async ({ offer }) => {
      const pc = createPeerConnection(appointmentId, iceServers);
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('webrtc:answer', { appointmentId, answer });
    };
    const onAnswer = async ({ answer }) => {
      if (pcRef.current) {
        await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer));
      }
    };
    const onCandidate = async ({ candidate }) => {
      if (pcRef.current) {
        await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
      }
    };
    const onEnded = () => {
      setNotice({ message: 'The consultation session has ended.' });
      closeRoom();
      load();
    };

    socket.on('consultation:message', onMessage);
    socket.on('consultation:peer-joined', onPeerJoined);
    socket.on('webrtc:offer', onOffer);
    socket.on('webrtc:answer', onAnswer);
    socket.on('webrtc:ice-candidate', onCandidate);
    socket.on('consultation:ended', onEnded);

    return () => {
      socket.off('consultation:message', onMessage);
      socket.off('consultation:peer-joined', onPeerJoined);
      socket.off('webrtc:offer', onOffer);
      socket.off('webrtc:answer', onAnswer);
      socket.off('webrtc:ice-candidate', onCandidate);
      socket.off('consultation:ended', onEnded);
    };
  }, [socket, room, closeRoom, load, setNotice]);

  useEffect(() => () => cleanupMedia(), [cleanupMedia]);

  async function openRoom(item) {
    try {
      const { data } = await api.get(`/consultations/${item._id}`);
      roomIdRef.current = item._id;
      setRoom(data);
      setMessages(data.session?.messages || []);
      setNotes(data.session?.notes || '');
      setMediaStatus(data.session?.status === 'Ended' ? 'Consultation ended (read-only history).' : 'Room ready. Start video or chat below.');
      setError('');
    } catch (requestError) { setError(getErrorMessage(requestError)); }
  }

  async function startVideoCall() {
    if (!room) return;
    const appointmentId = room.consultation._id;
    try {
      await api.post(`/consultations/${appointmentId}/start`);
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      localStreamRef.current = stream;
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      setMediaActive(true);
      setMediaStatus('Camera & microphone active. Waiting for participant…');
      const iceServers = room.webrtc?.iceServers || [{ urls: 'stun:stun.l.google.com:19302' }];
      const pc = createPeerConnection(appointmentId, iceServers);
      if (socket) {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('webrtc:offer', { appointmentId, offer });
      }
    } catch (err) {
      setMediaStatus(`Camera/mic unavailable (${err.message}). Real-time chat remains active.`);
    }
  }

  function toggleMic() {
    if (!localStreamRef.current) return;
    localStreamRef.current.getAudioTracks().forEach(t => { t.enabled = micMuted; });
    setMicMuted(!micMuted);
  }

  function toggleCam() {
    if (!localStreamRef.current) return;
    localStreamRef.current.getVideoTracks().forEach(t => { t.enabled = camOff; });
    setCamOff(!camOff);
  }

  function sendChat(event) {
    event.preventDefault();
    if (!chatText.trim() || !socket || !room) return;
    socket.emit('consultation:message', { appointmentId: room.consultation._id, text: chatText.trim() }, ack => {
      if (ack?.ok) setChatText('');
      else setError(ack?.error || 'Could not send message');
    });
  }

  async function saveNotes() {
    if (!room) return;
    try {
      const { data } = await api.patch(`/consultations/${room.consultation._id}/notes`, { notes });
      setNotice({ message: data.message });
    } catch (err) { setError(getErrorMessage(err)); }
  }

  async function endCall() {
    if (!room) return;
    try {
      const { data } = await api.post(`/consultations/${room.consultation._id}/end`);
      setNotice({ message: data.message });
      closeRoom();
      await load();
    } catch (err) { setError(getErrorMessage(err)); }
  }

  return <div>
    <PageHeader eyebrow="Telemedicine" title="Online consultations" description="WebRTC video rooms, Socket.io real-time chat, clinical notes, and consultation history." />
    {error && <div role="alert" className="mb-5 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
    {items.length ? <div className="grid gap-4 xl:grid-cols-2">{items.map(item => {
      const counterpart = user.role === 'patient' ? item.doctor : item.patient;
      return <article key={item._id} className="card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="rounded-full bg-teal/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-teal-dark">WebRTC Telemedicine</span>
            <h2 className="mt-3 font-bold">{user.role === 'patient' ? `Dr. ${counterpart?.name || 'Doctor'}` : counterpart?.name || 'Patient'}</h2>
            <p className="mt-1 text-sm text-muted">{user.role === 'patient' ? item.doctor?.specialization : `Patient ${item.patient?.patientId || ''}`}</p>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${item.status === 'Confirmed' ? 'bg-teal/10 text-teal-dark' : item.status === 'Completed' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'}`}>{item.status}</span>
        </div>
        <div className="mt-4 rounded-xl bg-slate-50 p-4">
          <p className="text-sm font-semibold">{new Date(`${item.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })} · {item.time}</p>
          <p className="mt-1 text-xs text-muted">{item.reason}</p>
          {item.session?.roomCode && <p className="mt-2 font-mono text-[11px] text-teal-dark">Room: {item.session.roomCode} · {item.session.status}{item.session.durationSeconds ? ` (${Math.ceil(item.session.durationSeconds / 60)} min)` : ''}</p>}
        </div>
        <button disabled={!['Confirmed', 'Completed'].includes(item.status)} onClick={() => openRoom(item)} className="btn-primary mt-4 w-full">
          {item.status === 'Pending' ? 'Waiting for confirmation' : item.status === 'Completed' ? 'View call history & notes →' : 'Join consultation room →'}
        </button>
      </article>;
    })}</div> : <div className="card py-14 text-center"><div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-teal/10 text-xl text-teal-dark">◉</div><h2 className="mt-4 font-bold">No online consultations</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">Online appointments will appear here once booked.</p></div>}

    {room && <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 overflow-y-auto bg-ink/60 p-4">
      <div className="mx-auto my-4 w-full max-w-5xl rounded-3xl bg-white p-5 shadow-2xl sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-teal-dark">Consultation Room · {room.session?.roomCode}</p>
            <h2 className="mt-1 text-xl font-bold">Dr. {room.consultation.doctor?.name} & {room.consultation.patient?.name}</h2>
            <p className="mt-1 text-xs text-muted">{mediaStatus}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {room.consultation.status === 'Confirmed' && !mediaActive && (
              <button onClick={startVideoCall} className="btn-primary px-3 py-2 text-xs">Start Video Call</button>
            )}
            {mediaActive && (
              <>
                <button onClick={toggleMic} className="btn-secondary px-3 py-2 text-xs">{micMuted ? 'Unmute Mic' : 'Mute Mic'}</button>
                <button onClick={toggleCam} className="btn-secondary px-3 py-2 text-xs">{camOff ? 'Camera On' : 'Camera Off'}</button>
              </>
            )}
            {user.role === 'doctor' && room.consultation.status === 'Confirmed' && (
              <button onClick={endCall} className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700">End Consultation</button>
            )}
            <button onClick={closeRoom} className="grid h-9 w-9 place-items-center rounded-xl bg-slate-100 text-slate-600" aria-label="Close room">×</button>
          </div>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-[1.35fr_.65fr]">
          <div className="space-y-4">
            <div className="relative grid aspect-video place-items-center overflow-hidden rounded-2xl bg-ink text-white">
              <video ref={remoteVideoRef} autoPlay playsInline className={`h-full w-full object-cover ${peerConnected ? 'block' : 'hidden'}`} />
              {!peerConnected && (
                <div className="p-6 text-center">
                  <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-white/10 text-2xl text-teal-300">◉</div>
                  <p className="mt-3 text-sm font-semibold">{mediaActive ? 'Waiting for remote participant video…' : 'Secure Telemedicine Session'}</p>
                  <p className="mt-1 text-xs text-slate-400">{mediaStatus}</p>
                </div>
              )}
              <video ref={localVideoRef} autoPlay muted playsInline className={`absolute bottom-3 right-3 h-28 w-40 rounded-xl border-2 border-white/30 bg-slate-900 object-cover ${mediaActive ? 'block' : 'hidden'}`} />
            </div>

            {user.role === 'doctor' ? (
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Clinical consultation notes</span>
                  <button onClick={saveNotes} className="text-xs font-semibold text-teal-dark hover:underline">Save notes</button>
                </div>
                <textarea rows="3" className="field resize-y" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Record clinical observations during the consultation…" />
              </div>
            ) : notes ? (
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-600">Doctor consultation notes</p>
                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{notes}</p>
              </div>
            ) : null}
          </div>

          <div className="flex h-[420px] flex-col rounded-2xl border border-slate-200 bg-slate-50">
            <div className="border-b border-slate-200 bg-white px-4 py-3 text-sm font-bold rounded-t-2xl">Live Consultation Chat</div>
            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {messages.length ? messages.map((msg, idx) => (
                <div key={msg._id || idx} className={`rounded-xl p-2.5 text-xs ${String(msg.sender) === String(user._id) ? 'ml-6 bg-teal text-white' : 'mr-6 bg-white text-ink border border-slate-100'}`}>
                  <p className="font-bold opacity-80">{msg.senderName} ({msg.senderRole})</p>
                  <p className="mt-1">{msg.text}</p>
                </div>
              )) : <p className="p-4 text-center text-xs text-muted">No messages yet. Say hello to start the session.</p>}
            </div>
            {room.consultation.status === 'Confirmed' && (
              <form onSubmit={sendChat} className="flex gap-2 border-t border-slate-200 bg-white p-2.5 rounded-b-2xl">
                <input className="field py-2 text-xs" value={chatText} onChange={e => setChatText(e.target.value)} placeholder="Type a secure message…" maxLength="2000" />
                <button type="submit" className="btn-primary px-3 py-2 text-xs">Send</button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>}
  </div>;
}
