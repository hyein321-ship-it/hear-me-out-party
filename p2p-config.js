// =====================================================================
//  HEAR ME OUT CAKE — P2P 연결 설정 (보통은 아무것도 바꾸지 않아도 돼요)
// ---------------------------------------------------------------------
//  null 로 두면 PeerJS 무료 기본값을 써요:
//   - 시그널링(서로 찾아주는) 서버: 0.peerjs.com  (회원가입·API 키 없음)
//   - ICE: Google STUN + PeerJS 무료 TURN(중계) 서버
// =====================================================================

// 직접 PeerServer를 운영할 때만: { host: "my-peer.example.com", port: 443, path: "/", secure: true }
export const PEER_SERVER = null;

// 회사·학교 와이파이 등에서 연결이 계속 실패해서 내 TURN 서버를 쓰고 싶을 때만 (README 참고)
// 예) [{ urls: "stun:stun.l.google.com:19302" },
//      { urls: "turn:turn.example.com:3478", username: "사용자이름", credential: "비밀번호" }]
export const ICE_SERVERS = null;
