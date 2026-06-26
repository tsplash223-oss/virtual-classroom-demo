import { useEffect, useMemo, useState } from "react";
import { captionsForLanguage, getRoomCaptions } from "../services/captionService";
import { CaptionHistory, CurrentCaptionOverlay } from "./ClassroomCaptions";

function StudentCaptionChannel({ roomName, preferredLanguage }) {
  const [receivedCaptions, setReceivedCaptions] = useState([]);

  useEffect(() => {
    let isCurrent = true;

    async function pollCaptions() {
      if (!roomName) return;
      try {
        const captions = await getRoomCaptions(roomName);
        if (isCurrent) setReceivedCaptions(Array.isArray(captions) ? captions : []);
      } catch (error) {
        if (import.meta.env.DEV) console.warn("Unable to poll classroom captions", error);
      }
    }

    pollCaptions();
    const pollId = window.setInterval(pollCaptions, 2000);

    return () => {
      isCurrent = false;
      window.clearInterval(pollId);
    };
  }, [roomName]);

  const visibleCaptions = useMemo(
    () => captionsForLanguage(receivedCaptions, preferredLanguage),
    [receivedCaptions, preferredLanguage]
  );
  const latestCaption = visibleCaptions[visibleCaptions.length - 1];

  return (
    <>
      <CurrentCaptionOverlay
        caption={latestCaption}
        language={latestCaption?.language || preferredLanguage}
      />
      <CaptionHistory history={visibleCaptions} studentView />
      {import.meta.env.DEV && (
        <small className="caption-debug">
          roomName: {roomName || "missing"} | captions received: {receivedCaptions.length} | latest caption time: {latestCaption?.createdAt || "none"}
        </small>
      )}
    </>
  );
}

export default StudentCaptionChannel;
