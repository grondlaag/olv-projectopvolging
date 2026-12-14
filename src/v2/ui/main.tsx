import { createRoot } from "react-dom/client"
import { connect } from "../infrastructure/local"
import { Projects } from "./projects"
import "./projects.css"
const root = createRoot(document.getElementById("root")!)
connect()
  .then((db) => root.render(<Projects {...db} />))
  .catch(() =>
    root.render(
      <main role="alert">
        De lokale werkruimte kan niet worden geopend. Controleer de
        browseropslag en laad opnieuw.
      </main>,
    ),
  )
import "./work.css"
import "./shell.css"
