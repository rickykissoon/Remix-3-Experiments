/// <reference lib="dom" />
/** @jsxImportSource @remix-run/dom */

import { createRoot, type Remix } from "@remix-run/dom";

function App(this: Remix.Handle) {
    return () => (
        <main style={{display:"grid",placeItems:"center",height:"100vh",gap:16}}>
            <h1>Remix 3 Minimal</h1>
        </main>
    );
}

const mount = document.getElementById("app")!;
createRoot(mount).render(<App />);