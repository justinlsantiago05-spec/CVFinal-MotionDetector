// UI strings: the single source for all visible text and announcements (owner: frontend-engineer).
// GENERATED from the copy deck in docs/ux-flows.md section 5 by tools/gen-copy.py. Do not hand-edit strings here;
// change the deck and run: python3 tools/gen-copy.py. {braces} are filled by fmt().
export const COPY = {
  "app": {
    "name": "Motion Detector",
    "tagline": "Private motion detection. Video never leaves this device."
  },
  "nav": {
    "label": "Main",
    "detector": "Detector",
    "howItWorks": "How it works",
    "resources": "Resources",
    "skip": "Skip to the camera"
  },
  "states": {
    "LoadingOpenCV": {
      "title": "Getting the detector ready",
      "message": "This takes a few seconds the first time."
    },
    "OpenCVFallback": {
      "title": "Using a backup source",
      "message": "The detector couldn't load from this site, so its file is loading from a backup source (jsDelivr). Your video is never sent."
    },
    "OpenCVFailed": {
      "title": "The detector couldn't load",
      "message": "Check your connection and try again.",
      "action": "Try again"
    },
    "Ready": {
      "title": "Ready when you are",
      "message": "Video stays on this device and is never uploaded.",
      "action": "Start camera"
    },
    "RequestingCamera": {
      "title": "Waiting for camera access",
      "message": "Choose Allow in your browser's prompt.",
      "action": "Cancel"
    },
    "CameraDenied": {
      "title": "Camera access is off",
      "message": "Turn it on from the camera icon in the address bar, then try again.",
      "action": "Try again"
    },
    "CameraBusy": {
      "title": "Your camera is busy",
      "message": "Another app is using it. Close that app, then try again.",
      "action": "Try again"
    },
    "NoCamera": {
      "title": "No camera found",
      "message": "Connect a camera, then try again.",
      "action": "Try again"
    },
    "CameraUnavailable": {
      "title": "The camera can't start",
      "message": "Something stopped it. Close other apps that use the camera, then try again.",
      "action": "Try again"
    },
    "InsecureContext": {
      "title": "This page isn't secure",
      "message": "The camera needs a secure connection (HTTPS). Open this site with https://, then reload.",
      "action": "Reload"
    },
    "CameraLost": {
      "title": "The camera disconnected",
      "message": "It stopped sending video. Check the connection, then try again.",
      "action": "Try again"
    },
    "WarmingUp": {
      "title": "Learning the scene",
      "message": "Hold still for a moment. Alerts and saves start when it's done."
    },
    "Relearning": {
      "title": "Learning the scene again",
      "message": "Your change needs a fresh look. Alerts and saves resume in a few seconds."
    },
    "Watching": {
      "title": "Watching"
    },
    "Motion": {
      "title": "Motion"
    },
    "Paused": {
      "title": "Paused",
      "message": "Detection pauses while this tab is in the background. Your camera stays on until you stop it."
    },
    "Stopped": {
      "title": "Stopped",
      "message": "The camera is off.",
      "action": "Start camera"
    },
    "DBBlocked": {
      "title": "Close other Motion Detector tabs",
      "message": "Another tab is using an older version of your event library.",
      "action": "Reload"
    },
    "StorageFull": {
      "title": "Storage is full",
      "message": "Older events were removed to make room.",
      "action": "Review events"
    },
    "ResetBlocked": {
      "title": "Close other tabs to finish resetting",
      "message": "Your data is deleted as soon as the other Motion Detector tabs close.",
      "action": "Try again"
    },
    "DetectorRestarted": {
      "title": "The detector restarted",
      "message": "Everything is running again."
    },
    "Incognito": {
      "title": "Looks like a private window",
      "message": "Events are kept only while this window is open."
    }
  },
  "controls": {
    "start": {
      "label": "Start camera"
    },
    "stop": {
      "label": "Stop camera"
    },
    "library": {
      "label": "Library",
      "aria": "Event library, {n} events",
      "ariaOne": "Event library, 1 event"
    },
    "details": {
      "label": "Detector status"
    },
    "privacy": {
      "label": "Privacy details"
    },
    "close": {
      "label": "Close"
    },
    "back": {
      "label": "Back"
    }
  },
  "mode": {
    "label": "Detection mode",
    "standard": {
      "label": "Standard",
      "help": "Settles fast. Best for a steady room."
    },
    "adaptive": {
      "label": "Adaptive",
      "help": "Takes a few seconds to learn the scene. Copes better with changing light and swaying plants."
    },
    "changed": {
      "message": "Switching mode. The detector needs a few seconds to learn the scene again."
    }
  },
  "sliders": {
    "sensitivity": {
      "label": "Sensitivity",
      "help": "Higher catches subtle movement but may react to lighting changes.",
      "min": "Lower",
      "max": "Higher",
      "valuetext": "Sensitivity {v} of 100"
    },
    "minSize": {
      "label": "Minimum size",
      "help": "Ignore movement smaller than this part of the picture.",
      "min": "Smaller",
      "max": "Larger",
      "output": "{v} % of frame",
      "valuetext": "Minimum size {v} percent of frame"
    },
    "relearnHint": {
      "message": "In Adaptive mode, changes apply when you let go. The detector then learns the scene again."
    }
  },
  "library": {
    "title": "Event library",
    "empty": {
      "title": "No events yet",
      "message": "When motion is detected, a snapshot appears here.",
      "action": "Start camera"
    },
    "count": {
      "message": "{n} of 50 events"
    },
    "limit": {
      "message": "Keeps the latest 50 events on this device. Saves at most one every 10 seconds."
    },
    "saved": {
      "message": "Event saved"
    },
    "cooldown": {
      "message": "Next save in {s} s"
    },
    "defaultName": "Motion at {time}",
    "cardLabel": "{name}, {date}"
  },
  "event": {
    "rename": {
      "label": "Rename",
      "fieldLabel": "Event name",
      "save": "Save name",
      "cancel": "Cancel",
      "hint": "Up to 60 characters.",
      "emptyError": "Enter a name, or cancel to keep the old one.",
      "done": "Renamed to {name}"
    },
    "view": {
      "label": "View",
      "result": "Result",
      "original": "Original",
      "resultCaption": "Result, with boxes around what moved.",
      "originalCaption": "Original, exactly as the camera saw it.",
      "resultAlt": "{name}: frame with boxes around the movement",
      "originalAlt": "{name}: original frame",
      "thumbAlt": "{name}: preview"
    },
    "meta": {
      "motionSize": "Motion size {pct} % of frame"
    },
    "download": {
      "result": "Download result",
      "original": "Download original",
      "done": "Download started"
    },
    "delete": {
      "label": "Delete",
      "done": "Event deleted",
      "undo": "Undo",
      "undone": "Event restored"
    }
  },
  "alerts": {
    "deleteEvent": {
      "title": "Delete this event?",
      "message": "Its original and result images are removed from this browser.",
      "actions": [
        "Cancel",
        "Delete"
      ],
      "destructive": "Delete"
    },
    "resetData": {
      "title": "Delete all events and settings?",
      "message": "This removes every event and your settings from this browser. Files you downloaded are not affected. This can't be undone.",
      "actions": [
        "Cancel",
        "Delete all"
      ],
      "destructive": "Delete all"
    }
  },
  "help": {
    "cameraDenied": {
      "link": "How do I do this?",
      "title": "How to turn the camera back on",
      "steps": [
        "Select the camera icon in the address bar.",
        "Choose Allow.",
        "Select Try again."
      ]
    },
    "stuck": {
      "title": "If something is stuck",
      "steps": [
        "Reload this page.",
        "Close other Motion Detector tabs.",
        "Choose Restart detector.",
        "As a last step, choose Reset app data."
      ]
    }
  },
  "hints": {
    "cameraIndicator": "Your browser shows a camera indicator while the camera is on. That's expected."
  },
  "resetDone": {
    "message": "All events and settings were deleted."
  },
  "pages": {
    "howItWorks": {
      "title": "How it works"
    },
    "resources": {
      "title": "Resources"
    }
  },
  "announce": {
    "ResetBlocked": "Close other tabs to finish resetting",
    "LoadingOpenCV": "Getting the detector ready",
    "OpenCVFallback": "Using a backup source",
    "Ready": "Ready. Start camera when you are.",
    "RequestingCamera": "Waiting for camera access",
    "WarmingUp": "Learning the scene",
    "Relearning": "Learning the scene again",
    "Watching": "Watching for motion",
    "MotionSaved": "Motion detected. Event saved.",
    "MotionNotSaved": "Motion detected.",
    "Paused": "Paused",
    "Stopped": "Stopped",
    "EventDeleted": "Event deleted. Undo is available.",
    "ResetDone": "All events and settings were deleted."
  },
  "health": {
    "title": "Detector status",
    "rows": [
      "OpenCV version and source",
      "Frames per second",
      "Processing time",
      "Last reply",
      "Restarts",
      "Camera size",
      "Library status",
      "Event library",
      "Storage used"
    ],
    "sourceValues": {
      "self": "this site",
      "cdn": "jsDelivr backup"
    },
    "actions": [
      "Restart detector",
      "Reset app data"
    ],
    "privacy": {
      "title": "Your privacy",
      "message": "Video and snapshots never leave this device.",
      "privateWindow": "In a private window, events are kept only while it is open.",
      "stored": "Each event saves the original snapshot, a copy with boxes, and a small thumbnail, only in this browser.",
      "backup": "If the detector can't load from this site, its file is downloaded from the jsDelivr CDN. jsDelivr can see your IP address and browser type, as with any download. Your video is never sent."
    },
    "incognito": "This looks like a private window: events are kept only while it is open.",
    "values": {
      "notLoaded": "Not loaded",
      "none": "-",
      "dbOpen": "open",
      "dbBlocked": "blocked",
      "dbClosed": "closed",
      "dbOpening": "opening",
      "ms": "{avg} ms (95th percentile {p95} ms)",
      "last": "{s} s ago",
      "restarts": "{n}",
      "restartsWithReason": "{n} (last reason: {reason})",
      "events": "{n} of 50",
      "storage": "{used} of {quota}",
      "size": "{w} x {h}",
      "version": "{v}, {source}"
    }
  }
};

/** Fill {placeholders}. @param {string} s @param {Record<string,string|number>} [vars] */
export const fmt = (s, vars = {}) => s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
