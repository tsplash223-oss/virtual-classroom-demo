import { useEffect, useState } from "react";
import { JitsiMeeting } from "@jitsi/react-sdk";
import { apiRequest } from "../services/apiClient";
import { startClassroomSession } from "../services/videoProviderService";

function ClassroomVideo({ classData, displayName, email = "", userId = "", role = "Student" }) {
  const session = startClassroomSession(classData);
  const requestKey = `${session.savedRoomName}:${userId}:${role}:${displayName}:${email}`;
  const [tokenState, setTokenState] = useState({ requestKey: "", credentials: null, error: "" });

  useEffect(() => {
    let isCurrent = true;
    if (!session.isAvailable) return () => { isCurrent = false; };
    if (session.demoMode) {
      setTokenState({
        requestKey,
        credentials: {
          domain: session.domain,
          roomName: session.roomName,
          jwt: undefined,
        },
        error: "",
      });
      return () => { isCurrent = false; };
    }

    apiRequest("/api/jaas/token", {
      method: "POST",
      body: JSON.stringify({
        roomName: session.savedRoomName,
        displayName,
        email,
        userId,
        role,
      }),
    })
      .then((result) => {
        if (isCurrent) setTokenState({ requestKey, credentials: result, error: "" });
      })
      .catch((requestError) => {
        if (isCurrent) setTokenState({ requestKey, credentials: null, error: requestError.message });
      });

    return () => { isCurrent = false; };
  }, [displayName, email, requestKey, role, session.demoMode, session.domain, session.isAvailable, session.roomName, session.savedRoomName, userId]);

  if (!session.isAvailable) {
    return <div className="empty-state">{session.message}</div>;
  }
  const currentTokenState = tokenState.requestKey === requestKey ? tokenState : null;
  if (currentTokenState?.error) return <div className="empty-state">{currentTokenState.error}</div>;
  if (!currentTokenState?.credentials) return <div className="empty-state">Connecting to the classroom…</div>;
  const credentials = currentTokenState.credentials;

  return (
    <JitsiMeeting
      domain={credentials.domain}
      roomName={credentials.roomName}
      jwt={credentials.jwt}
      userInfo={{ displayName, email }}
      getIFrameRef={(iframeRef) => {
        iframeRef.style.height = "100%";
        iframeRef.style.width = "100%";
      }}
    />
  );
}

export default ClassroomVideo;
