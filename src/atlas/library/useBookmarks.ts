import { useState } from "react";
import { memberById } from "../compare";
import { journeyById, personById, placeById, storyById } from "../data";
import { createNotebook, type Backup, type Target } from "../notebook/model";

const notebook = createNotebook({
  journeys: journeyById,
  stories: storyById,
  person: personById,
  family: memberById,
  place: placeById,
});

export function useBookmarks() {
  const [state, setState] = useState(notebook.load);

  return {
    ...state,
    toggle: (id: string) => setState(notebook.toggle(state, id)),
    update: (target: Target, edit: { saved: boolean } | { note: string }) =>
      setState(notebook.update(state, target, edit)),
    readBackup: notebook.readBackup,
    merge: (backup: Backup) => setState(notebook.merge(state, backup)),
  };
}

export type Bookmarks = ReturnType<typeof useBookmarks>;
