import { createRoot } from "react-dom/client";
import { Viewer } from "../src/game/building/Viewer";
import "../src/styles/app.css";

// The building on a page of its own, which stays as it is while the code changes.
createRoot(document.getElementById("root")!).render(<Viewer />);
