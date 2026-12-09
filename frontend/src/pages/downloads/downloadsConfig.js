// The data files are published with the paper. Until then the Downloads page lists the files and their dictionaries
// without links; building the frontend with VITE_DOWNLOADS_AVAILABLE=true turns the links on (one switch, no code
// change). The files are then served by the backend host from frontend/public/downloads/<release>/.
export const DOWNLOADS_AVAILABLE = import.meta.env.VITE_DOWNLOADS_AVAILABLE === "true";
