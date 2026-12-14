import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  getVoiceNotes,
  getVoiceNoteStats,
  uploadVoiceNote,
  renameVoiceNote,
  toggleVoiceFavorite,
  toggleVoicePin,
  updateListeningTime,
  deleteVoiceNote,
} from "../../services/voiceNoteService";

import "./VoiceNotes.css";


// ============================================================
// ICONS
// ============================================================

const MicIcon = () => (
  <span className="vn-icon">🎙️</span>
);

const PlayIcon = () => (
  <span className="vn-icon">▶</span>
);

const StopIcon = () => (
  <span className="vn-icon">⏹</span>
);


// ============================================================
// FORMAT TIME
// ============================================================

const formatTime = (seconds = 0) => {

  const total =
    Math.max(
      0,
      Math.floor(seconds)
    );

  const minutes =
    Math.floor(
      total / 60
    );

  const secs =
    total % 60;


  return `${String(minutes).padStart(
    2,
    "0"
  )}:${String(secs).padStart(
    2,
    "0"
  )}`;
};


// ============================================================
// FORMAT DATE
// ============================================================

const formatDate = (
  date
) => {

  if (!date) {
    return "Recently";
  }

  return new Date(
    date
  ).toLocaleString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }
  );
};


// ============================================================
// TEXT TO SPEECH
// ============================================================

const speakText = (
  text
) => {

  if (!text) {
    return;
  }


  if (
    !("speechSynthesis" in window)
  ) {

    alert(
      "Text-to-Speech is not supported in this browser."
    );

    return;
  }


  window.speechSynthesis.cancel();


  const speech =
    new SpeechSynthesisUtterance(
      text
    );


  speech.lang =
    "en-IN";

  speech.rate =
    0.95;

  speech.pitch =
    1;


  window.speechSynthesis.speak(
    speech
  );
};


// ============================================================
// COMPONENT
// ============================================================

const VoiceNotes = () => {

  // ----------------------------------------------------------
  // DATA
  // ----------------------------------------------------------

  const [
    voiceNotes,
    setVoiceNotes,
  ] = useState([]);


  const [
    stats,
    setStats,
  ] = useState({
    totalRecordings: 0,
    totalDuration: 0,
    favorites: 0,
    listeningSeconds: 0,
  });


  const [
    selectedNote,
    setSelectedNote,
  ] = useState(null);


  // ----------------------------------------------------------
  // UI
  // ----------------------------------------------------------

  const [
    search,
    setSearch,
  ] = useState("");


  const [
    category,
    setCategory,
  ] = useState("All");


  const [
    loading,
    setLoading,
  ] = useState(true);


  const [
    processing,
    setProcessing,
  ] = useState(false);


  const [
    error,
    setError,
  ] = useState("");


  const [
    recording,
    setRecording,
  ] = useState(false);


  const [
    transcript,
    setTranscript,
  ] = useState("");


  const [
    recordingSeconds,
    setRecordingSeconds,
  ] = useState(0);


  // ----------------------------------------------------------
  // REFS
  // ----------------------------------------------------------

  const mediaRecorderRef =
    useRef(null);


  const mediaStreamRef =
    useRef(null);


  const audioChunksRef =
    useRef([]);


  const recognitionRef =
    useRef(null);


  const timerRef =
    useRef(null);


  const audioRef =
    useRef(null);


  const listeningStartRef =
    useRef(null);


  // ==========================================================
  // LOAD DATA
  // ==========================================================

  const loadData = async () => {

    try {

      setLoading(true);

      setError("");


      const [
        notesResponse,
        statsResponse,
      ] = await Promise.all([

        getVoiceNotes(),

        getVoiceNoteStats(),

      ]);


      const notes =
        notesResponse?.voiceNotes ||
        [];


      setVoiceNotes(
        notes
      );


      setStats(
        statsResponse?.stats || {
          totalRecordings: 0,
          totalDuration: 0,
          favorites: 0,
          listeningSeconds: 0,
        }
      );


      if (
        notes.length > 0 &&
        !selectedNote
      ) {

        setSelectedNote(
          notes[0]
        );
      }

    } catch (err) {

      console.error(
        err
      );

      setError(
        err.message ||
        "Failed to load voice notes."
      );

    } finally {

      setLoading(false);
    }
  };


  useEffect(() => {

    loadData();

  }, []);


  // ==========================================================
  // START RECORDING
  // ==========================================================

  const startRecording =
    async () => {

      try {

        setError("");

        setTranscript("");

        setRecordingSeconds(0);


        // ----------------------------------------------------
        // MICROPHONE
        // ----------------------------------------------------

        const stream =
          await navigator.mediaDevices.getUserMedia(
            {
              audio: true,
            }
          );


        mediaStreamRef.current =
          stream;


        audioChunksRef.current =
          [];


        // ----------------------------------------------------
        // MEDIA RECORDER
        // ----------------------------------------------------

        let mimeType =
          "audio/webm;codecs=opus";


        if (
          !MediaRecorder.isTypeSupported(
            mimeType
          )
        ) {

          mimeType =
            "audio/webm";
        }


        const recorder =
          new MediaRecorder(
            stream,
            {
              mimeType,
            }
          );


        mediaRecorderRef.current =
          recorder;


        recorder.ondataavailable =
          (event) => {

            if (
              event.data &&
              event.data.size > 0
            ) {

              audioChunksRef.current.push(
                event.data
              );
            }
          };


        recorder.onstop =
          async () => {

            const blob =
              new Blob(
                audioChunksRef.current,
                {
                  type:
                    mimeType,
                }
              );


            await processRecording(
              blob
            );
          };


        recorder.start(
          250
        );


        // ----------------------------------------------------
        // SPEECH RECOGNITION
        // ----------------------------------------------------

        const SpeechRecognition =
          window.SpeechRecognition ||
          window.webkitSpeechRecognition;


        if (
          SpeechRecognition
        ) {

          const recognition =
            new SpeechRecognition();


          recognition.continuous =
            true;

          recognition.interimResults =
            true;

          recognition.lang =
            "en-IN";


          recognition.onresult =
            (event) => {

              let finalText =
                "";

              let interimText =
                "";


              for (
                let i =
                  event.resultIndex;
                i <
                event.results.length;
                i++
              ) {

                const result =
                  event.results[i];


                if (
                  result.isFinal
                ) {

                  finalText +=
                    result[0].transcript +
                    " ";

                } else {

                  interimText +=
                    result[0].transcript;
                }
              }


              setTranscript(
                (previous) => {

                  const existing =
                    finalText.trim()
                      ? `${previous} ${finalText}`
                      : previous;


                  return (
                    existing.trim() +
                    (
                      interimText
                        ? ` ${interimText}`
                        : ""
                    )
                  ).trim();
                }
              );
            };


          recognition.onerror =
            (event) => {

              console.warn(
                "Speech Recognition Error:",
                event.error
              );
            };


          recognition.onend =
            () => {

              if (
                mediaRecorderRef.current &&
                mediaRecorderRef.current.state ===
                  "recording"
              ) {

                try {

                  recognition.start();

                } catch {}
              }
            };


          recognitionRef.current =
            recognition;


          recognition.start();

        } else {

          console.warn(
            "Speech Recognition not supported."
          );
        }


        // ----------------------------------------------------
        // TIMER
        // ----------------------------------------------------

        timerRef.current =
          setInterval(() => {

            setRecordingSeconds(
              (seconds) =>
                seconds + 1
            );

          }, 1000);


        setRecording(
          true
        );

      } catch (err) {

        console.error(
          err
        );

        setError(
          "Microphone permission is required. Please allow microphone access."
        );
      }
    };


  // ==========================================================
  // STOP RECORDING
  // ==========================================================

  const stopRecording =
    () => {

      try {

        // ----------------------------------------------------
        // SPEECH RECOGNITION STOP
        // ----------------------------------------------------

        if (
          recognitionRef.current
        ) {

          try {

            recognitionRef.current.stop();

          } catch {}

          recognitionRef.current =
            null;
        }


        // ----------------------------------------------------
        // MEDIA RECORDER STOP
        // ----------------------------------------------------

        if (
          mediaRecorderRef.current &&
          mediaRecorderRef.current.state !==
            "inactive"
        ) {

          mediaRecorderRef.current.stop();
        }


        // ----------------------------------------------------
        // MICROPHONE STOP
        // ----------------------------------------------------

        if (
          mediaStreamRef.current
        ) {

          mediaStreamRef.current
            .getTracks()
            .forEach(
              (track) =>
                track.stop()
            );

          mediaStreamRef.current =
            null;
        }


        // ----------------------------------------------------
        // TIMER
        // ----------------------------------------------------

        if (
          timerRef.current
        ) {

          clearInterval(
            timerRef.current
          );

          timerRef.current =
            null;
        }


        setRecording(
          false
        );

      } catch (err) {

        console.error(
          err
        );
      }
    };


  // ==========================================================
  // PROCESS RECORDING
  // ==========================================================

  const processRecording =
    async (
      blob
    ) => {

      try {

        setProcessing(
          true
        );

        setError("");


        const spokenText =
          transcript.trim();


        if (!spokenText) {

          setError(
            "No speech detected. Please try recording again."
          );

          setProcessing(
            false
          );

          return;
        }


        // ----------------------------------------------------
        // TITLE
        // ----------------------------------------------------

        const title =
          spokenText.length > 50
            ? spokenText.slice(
                0,
                50
              ) + "..."
            : spokenText;


        // ----------------------------------------------------
        // UPLOAD
        // ----------------------------------------------------

        const response =
          await uploadVoiceNote({

            blob,

            title,

            category:
              category === "All"
                ? "Other"
                : category,

            duration:
              recordingSeconds,

            language:
              "en",
          });


        const newNote =
          response?.voiceNote;


        if (newNote) {

          setVoiceNotes(
            (previous) => [
              newNote,
              ...previous,
            ]
          );


          setSelectedNote(
            newNote
          );
        }


        // ----------------------------------------------------
        // REFRESH STATS
        // ----------------------------------------------------

        const statsResponse =
          await getVoiceNoteStats();


        setStats(
          statsResponse?.stats ||
          stats
        );


        // ----------------------------------------------------
        // SHOW TRANSCRIPT
        // ----------------------------------------------------

        setTranscript(
          response?.transcript ||
          spokenText
        );


      } catch (err) {

        console.error(
          "Voice processing error:",
          err
        );

        setError(
          err.message ||
          "Failed to process recording."
        );

      } finally {

        setProcessing(
          false
        );
      }
    };


  // ==========================================================
  // FILTER
  // ==========================================================

  const filteredNotes =
    voiceNotes.filter(
      (note) => {

        const matchesSearch =
          !search.trim() ||
          note.title
            ?.toLowerCase()
            .includes(
              search.toLowerCase()
            ) ||
          note.transcript
            ?.toLowerCase()
            .includes(
              search.toLowerCase()
            );


        const matchesCategory =
          category === "All" ||
          note.category ===
            category;


        return (
          matchesSearch &&
          matchesCategory
        );
      }
    );


  // ==========================================================
  // SELECT NOTE
  // ==========================================================

  const selectNote =
    (note) => {

      setSelectedNote(
        note
      );

      setTranscript(
        note.transcript ||
        ""
      );
    };


  // ==========================================================
  // FAVORITE
  // ==========================================================

  const handleFavorite =
    async () => {

      if (
        !selectedNote?._id
      ) {
        return;
      }


      try {

        const response =
          await toggleVoiceFavorite(
            selectedNote._id
          );


        const updated =
          response.voiceNote;


        setSelectedNote(
          updated
        );


        setVoiceNotes(
          (previous) =>
            previous.map(
              (note) =>
                note._id ===
                updated._id
                  ? updated
                  : note
            )
        );


        const statsResponse =
          await getVoiceNoteStats();


        setStats(
          statsResponse.stats
        );

      } catch (err) {

        setError(
          err.message
        );
      }
    };


  // ==========================================================
  // PIN
  // ==========================================================

  const handlePin =
    async () => {

      if (
        !selectedNote?._id
      ) {
        return;
      }


      try {

        const response =
          await toggleVoicePin(
            selectedNote._id
          );


        const updated =
          response.voiceNote;


        setSelectedNote(
          updated
        );


        setVoiceNotes(
          (previous) =>
            previous.map(
              (note) =>
                note._id ===
                updated._id
                  ? updated
                  : note
            )
        );

      } catch (err) {

        setError(
          err.message
        );
      }
    };


  // ==========================================================
  // RENAME
  // ==========================================================

  const handleRename =
    async () => {

      if (
        !selectedNote?._id
      ) {
        return;
      }


      const title =
        window.prompt(
          "Enter new voice note title:",
          selectedNote.title
        );


      if (
        !title?.trim()
      ) {
        return;
      }


      try {

        const response =
          await renameVoiceNote(
            selectedNote._id,
            title
          );


        const updated =
          response.voiceNote;


        setSelectedNote(
          updated
        );


        setVoiceNotes(
          (previous) =>
            previous.map(
              (note) =>
                note._id ===
                updated._id
                  ? updated
                  : note
            )
        );

      } catch (err) {

        setError(
          err.message
        );
      }
    };


  // ==========================================================
  // DELETE
  // ==========================================================

  const handleDelete =
    async () => {

      if (
        !selectedNote?._id
      ) {
        return;
      }


      const confirmDelete =
        window.confirm(
          "Delete this voice note?"
        );


      if (!confirmDelete) {
        return;
      }


      try {

        await deleteVoiceNote(
          selectedNote._id
        );


        const remaining =
          voiceNotes.filter(
            (note) =>
              note._id !==
              selectedNote._id
          );


        setVoiceNotes(
          remaining
        );


        setSelectedNote(
          remaining[0] ||
            null
        );


        setTranscript(
          remaining[0]
            ?.transcript ||
            ""
        );


        const statsResponse =
          await getVoiceNoteStats();


        setStats(
          statsResponse.stats
        );

      } catch (err) {

        setError(
          err.message
        );
      }
    };


  // ==========================================================
  // AUDIO PLAY
  // ==========================================================

  const handleAudioPlay =
    () => {

      listeningStartRef.current =
        Date.now();
    };


  const handleAudioPause =
    async () => {

      if (
        !selectedNote?._id ||
        !listeningStartRef.current
      ) {
        return;
      }


      const seconds =
        Math.floor(
          (
            Date.now() -
            listeningStartRef.current
          ) / 1000
        );


      listeningStartRef.current =
        null;


      if (
        seconds <= 0
      ) {
        return;
      }


      try {

        await updateListeningTime(
          selectedNote._id,
          seconds
        );

      } catch {}
    };


  // ==========================================================
  // DOWNLOAD
  // ==========================================================

  const handleDownload =
    () => {

      if (
        !selectedNote?.audioUrl
      ) {
        return;
      }


      const url =
        `http://localhost:5000${selectedNote.audioUrl}`;


      const link =
        document.createElement(
          "a"
        );


      link.href =
        url;


      link.download =
        selectedNote.originalName ||
        "voice-note.webm";


      document.body.appendChild(
        link
      );


      link.click();


      document.body.removeChild(
        link
      );
    };


  // ==========================================================
  // TOTAL DURATION
  // ==========================================================

  const totalDuration =
    formatTime(
      stats.totalDuration
    );


  // ==========================================================
  // RENDER
  // ==========================================================

  return (

    <div className="voice-notes-page">

      {/* ================================================== */}
      {/* HEADER */}
      {/* ================================================== */}

      <div className="voice-page-header">

        <div>

          <h1>
            Voice Notes
          </h1>

          <p>
            Record lectures, ideas, revision points,
            and important concepts so you can listen
            to them anytime.
          </p>

        </div>


        <button
          className={
            recording
              ? "record-button recording-button"
              : "record-button"
          }
          onClick={
            recording
              ? stopRecording
              : startRecording
          }
          disabled={
            processing
          }
        >

          {recording ? (
            <>
              <StopIcon />
              Stop Recording
            </>
          ) : (
            <>
              <MicIcon />
              Start Recording
            </>
          )}

        </button>

      </div>


      {/* ================================================== */}
      {/* ERROR */}
      {/* ================================================== */}

      {error && (

        <div className="voice-error">
          {error}
        </div>

      )}


      {/* ================================================== */}
      {/* RECORDING STATUS */}
      {/* ================================================== */}

      {(recording ||
        processing) && (

        <div className="recording-status">

          <div className="recording-status-icon">

            {recording
              ? "🎙️"
              : "🤖"}

          </div>


          <div>

            <strong>

              {recording
                ? "Listening..."
                : "AI is processing your voice..."}

            </strong>

            <span>

              {recording
                ? `Recording ${formatTime(
                    recordingSeconds
                  )}`
                : "Transcribing and generating answer..."}

            </span>

          </div>

        </div>

      )}


      {/* ================================================== */}
      {/* STATS */}
      {/* ================================================== */}

      <div className="voice-stats-grid">

        <div className="voice-stat-card">

          <span>
            Total Recordings
          </span>

          <strong>
            {stats.totalRecordings}
          </strong>

          <div className="stat-icon">
            🎧
          </div>

        </div>


        <div className="voice-stat-card">

          <span>
            Total Duration
          </span>

          <strong>
            {totalDuration}
          </strong>

          <div className="stat-icon">
            ◷
          </div>

        </div>


        <div className="voice-stat-card">

          <span>
            Favorites
          </span>

          <strong>
            {stats.favorites}
          </strong>

          <div className="stat-icon">
            ☆
          </div>

        </div>


        <div className="voice-stat-card">

          <span>
            Listening Time
          </span>

          <strong>
            {Math.ceil(
              stats.listeningSeconds / 60
            )}m
          </strong>

          <div className="stat-icon">
            🎧
          </div>

        </div>

      </div>


      {/* ================================================== */}
      {/* MAIN */}
      {/* ================================================== */}

      <div className="voice-main-grid">


        {/* ================================================= */}
        {/* LEFT PANEL */}
        {/* ================================================= */}

        <div className="voice-library">

          <div className="voice-search">

            <span>
              🔍
            </span>

            <input
              type="text"
              placeholder="Search voice notes..."
              value={search}
              onChange={(e) =>
                setSearch(
                  e.target.value
                )
              }
            />

          </div>


          <div className="voice-categories">

            {[
              "All",
              "React",
              "JavaScript",
              "Placement",
              "Other",
            ].map(
              (item) => (

                <button
                  key={item}
                  className={
                    category === item
                      ? "active"
                      : ""
                  }
                  onClick={() =>
                    setCategory(
                      item
                    )
                  }
                >
                  {item}
                </button>

              )
            )}

          </div>


          <div className="voice-note-list">

            {loading ? (

              <div className="voice-empty">
                Loading voice notes...
              </div>

            ) : filteredNotes.length ===
              0 ? (

              <div className="voice-empty">

                <div className="empty-icon">
                  🎙️
                </div>

                <strong>
                  No voice notes yet
                </strong>

                <span>
                  Click Start Recording
                  to create your first
                  voice note.
                </span>

              </div>

            ) : (

              filteredNotes.map(
                (note) => (

                  <button
                    key={note._id}
                    className={
                      selectedNote?._id ===
                      note._id
                        ? "voice-list-item active"
                        : "voice-list-item"
                    }
                    onClick={() =>
                      selectNote(
                        note
                      )
                    }
                  >

                    <div className="note-list-icon">

                      {note.isPinned
                        ? "📌"
                        : "🎙️"}

                    </div>


                    <div className="note-list-content">

                      <strong>
                        {note.title}
                      </strong>


                      <div>

                        <span>
                          {note.category ||
                            "Other"}
                        </span>

                        <small>
                          {formatTime(
                            note.duration
                          )}
                        </small>

                      </div>


                      <small>
                        {formatDate(
                          note.createdAt
                        )}
                      </small>

                    </div>

                  </button>

                )
              )

            )}

          </div>

        </div>


        {/* ================================================= */}
        {/* RIGHT PANEL */}
        {/* ================================================= */}

        <div className="voice-detail">

          {!selectedNote ? (

            <div className="voice-detail-empty">

              <div>
                🎙️
              </div>

              <h2>
                Start your Voice Learning
              </h2>

              <p>
                Record your question or lecture
                and AI StudyMate will transcribe
                and answer it.
              </p>

            </div>

          ) : (

            <>

              {/* ========================================== */}
              {/* DETAIL HEADER */}
              {/* ========================================== */}

              <div className="voice-detail-header">

                <div className="detail-title-section">

                  <div className="detail-audio-icon">
                    🔊
                  </div>


                  <div>

                    <h2>
                      {selectedNote.title}
                    </h2>


                    <div className="detail-meta">

                      <span>
                        {selectedNote.category ||
                          "Other"}
                      </span>

                      <small>
                        {formatDate(
                          selectedNote.createdAt
                        )}
                      </small>

                    </div>

                  </div>

                </div>


                <div className="detail-actions">

                  <button
                    onClick={
                      handlePin
                    }
                    className={
                      selectedNote.isPinned
                        ? "active-action"
                        : ""
                    }
                    title="Pin"
                  >
                    📌
                  </button>


                  <button
                    onClick={
                      handleFavorite
                    }
                    className={
                      selectedNote.isFavorite
                        ? "favorite-active"
                        : ""
                    }
                    title="Favorite"
                  >
                    ⭐
                  </button>


                  <button
                    onClick={
                      handleRename
                    }
                    title="Rename"
                  >
                    ✏️
                  </button>


                  <button
                    onClick={
                      handleDownload
                    }
                    title="Download"
                  >
                    ⬇️
                  </button>


                  <button
                    onClick={
                      handleDelete
                    }
                    title="Delete"
                  >
                    🗑️
                  </button>

                </div>

              </div>


              {/* ========================================== */}
              {/* AUDIO PLAYER */}
              {/* ========================================== */}

              {selectedNote.audioUrl && (

                <div className="audio-player-box">

                  <audio
                    ref={audioRef}
                    controls
                    src={
                      `http://localhost:5000${selectedNote.audioUrl}`
                    }
                    onPlay={
                      handleAudioPlay
                    }
                    onPause={
                      handleAudioPause
                    }
                    onEnded={
                      handleAudioPause
                    }
                  />

                </div>

              )}


              {/* ========================================== */}
              {/* YOUR SPEECH */}
              {/* ========================================== */}

              <div className="speech-text-box">

                <div className="section-heading">

                  <div>
                    📝
                  </div>

                  <div>

                    <strong>
                      Your Speech
                    </strong>

                    <span>
                      What you said
                    </span>

                  </div>

                </div>


                <div className="speech-content">

                  {transcript ? (
                    `"${transcript}"`
                  ) : (
                    "Your spoken text will appear here..."
                  )}

                </div>

              </div>


              {/* ========================================== */}
              {/* AI ASSISTANT */}
              {/* ========================================== */}

              <div className="ai-assistant-box">

                <div className="ai-assistant-header">

                  <div className="ai-icon">
                    ✨
                  </div>


                  <div>

                    <strong>
                      AI Study Assistant
                    </strong>

                    <span>
                      Powered by Groq AI
                    </span>

                  </div>

                </div>


                {/* AI ANSWER */}

                <div className="ai-answer">

                  <div className="ai-answer-title">
                    🤖 AI Answer
                  </div>


                  <div className="ai-answer-content">

                    {selectedNote.summary ? (

                      <div
                        className="ai-text"
                        dangerouslySetInnerHTML={{
                          __html:
                            selectedNote.summary
                              .replace(
                                /\n/g,
                                "<br />"
                              ),
                        }}
                      />

                    ) : (

                      <span>
                        Start recording and AI
                        StudyMate will answer your
                        question here.
                      </span>

                    )}

                  </div>

                </div>


                {/* KEY POINTS */}

                {selectedNote.keyPoints &&
                  selectedNote.keyPoints.length >
                    0 && (

                    <div className="key-points">

                      <div className="ai-answer-title">
                        💡 Key Points
                      </div>


                      <ul>

                        {selectedNote.keyPoints.map(
                          (
                            point,
                            index
                          ) => (

                            <li
                              key={index}
                            >
                              {point}
                            </li>

                          )
                        )}

                      </ul>

                    </div>

                  )}


                {/* BUTTONS */}

                <div className="ai-buttons">

                  <button
                    onClick={() =>
                      setTranscript(
                        selectedNote.transcript ||
                        ""
                      )
                    }
                  >
                    📝 AI Transcript
                  </button>


                  <button
                    onClick={() =>
                      speakText(
                        selectedNote.summary
                      )
                    }
                  >
                    🔊 Listen to Answer
                  </button>


                  <button
                    onClick={() =>
                      document
                        .querySelector(
                          ".key-points"
                        )
                        ?.scrollIntoView({
                          behavior:
                            "smooth",
                        })
                    }
                  >
                    💡 Key Points
                  </button>

                </div>

              </div>

            </>

          )}

        </div>

      </div>

    </div>
  );
};


export default VoiceNotes;