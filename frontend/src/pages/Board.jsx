import { useEffect, useState } from "react";
import { Clock, Megaphone, Pencil, Pin, Plus, Trash2 } from "lucide-react";

import PageShell from "../components/PageShell";
import SkeletonList from "../components/SkeletonList";
import NoteForm from "../components/board/NoteForm";
import { useAuth } from "../context/useAuth";

import { deleteNote, getNotes } from "../services/noteService";
import { listOf, readError } from "../utils/collections";
import { timeAgo } from "../utils/dates";
import { initialsFromName } from "../utils/profile";

/**
 * The household notice board.
 *
 * Every member reads it; only a parent pins, writes or takes something
 * down, which is the ParentWritesViewSet rule the API applies to the
 * calendar, the meal plan and lists as well.
 *
 * Ordering is the API's: pinned first, then newest. The board does not
 * re-sort, so what a parent pins is what rises for everybody.
 */
export default function Board() {
    const { user } = useAuth();
    const isParent = user.role === "parent";

    const [notes, setNotes] = useState([]);
    const [includeExpired, setIncludeExpired] = useState(false);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busyId, setBusyId] = useState(null);

    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setLoading(true);
            setError("");

            try {
                const data = await getNotes({ includeExpired });
                if (!cancelled) setNotes(listOf(data));
            } catch (err) {
                if (!cancelled) {
                    setError(readError(err, "Couldn't load the board."));
                    setNotes([]);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        load();

        return () => {
            cancelled = true;
        };
    }, [includeExpired]);

    const handleSaved = (saved) => {
        setNotes((previous) => {
            const next = previous.some((entry) => entry.id === saved.id)
                ? previous.map((entry) =>
                      entry.id === saved.id ? saved : entry
                  )
                : [saved, ...previous];

            // Mirror the API's ordering so a newly pinned notice moves at
            // once instead of waiting for the next load.
            return [...next].sort((a, b) => {
                if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
                return (b.created_at ?? "").localeCompare(a.created_at ?? "");
            });
        });

        setError("");
        setNotice(`Saved “${saved.title}”.`);
    };

    const handleDelete = async (note) => {
        setBusyId(note.id);
        setError("");
        setNotice("");

        try {
            await deleteNote(note.id);
            setNotes((previous) =>
                previous.filter((entry) => entry.id !== note.id)
            );
            setNotice(`Took down “${note.title}”.`);
        } catch (err) {
            setError(readError(err, "Couldn't take this notice down."));
        } finally {
            setBusyId(null);
        }
    };

    const pinnedCount = notes.filter((note) => note.is_pinned).length;

    return (
        <PageShell
            eyebrow="Household board"
            title="Notice board"
            counts={{ board: pinnedCount }}
            actions={
                isParent ? (
                    <button
                        className="btn btn-primary"
                        type="button"
                        onClick={() => {
                            setEditing(null);
                            setShowForm(true);
                        }}
                        disabled={loading}
                    >
                        <Plus size={16} />
                        New notice
                    </button>
                ) : null
            }
        >
            {error && (
                <div className="notice tone-danger" role="alert">
                    <p>{error}</p>
                </div>
            )}

            {notice && (
                <div className="notice tone-success" role="status">
                    <p>{notice}</p>
                </div>
            )}

            <section className="tile tone-board">
                <header className="tile-head">
                    <h2 className="tile-title">
                        <Megaphone aria-hidden="true" /> On the board
                    </h2>

                    {notes.length > 0 && (
                        <span className="tile-count">{notes.length}</span>
                    )}

                    <span className="tile-rule" />

                    <label className="check">
                        <input
                            type="checkbox"
                            checked={includeExpired}
                            onChange={(event) =>
                                setIncludeExpired(event.target.checked)
                            }
                        />
                        Show expired
                    </label>
                </header>

                {loading ? (
                    <SkeletonList rows={4} grid label="Loading the board" />
                ) : notes.length ? (
                    <div className="note-board">
                        {notes.map((note) => (
                            <NoteCard
                                key={note.id}
                                note={note}
                                canEdit={isParent}
                                busy={busyId === note.id}
                                onEdit={(target) => {
                                    setEditing(target);
                                    setShowForm(true);
                                }}
                                onDelete={handleDelete}
                            />
                        ))}
                    </div>
                ) : (
                    <div className="empty">
                        <Megaphone />
                        <p className="empty-title">The board is clear</p>
                        <p className="empty-text">
                            {isParent
                                ? "Post a notice and everyone in the household sees it."
                                : includeExpired
                                  ? "Nothing has been posted yet."
                                  : "Nothing is up right now. A parent posts notices here."}
                        </p>

                        {isParent && (
                            <button
                                className="btn btn-primary btn-sm"
                                type="button"
                                onClick={() => {
                                    setEditing(null);
                                    setShowForm(true);
                                }}
                            >
                                <Plus size={16} />
                                Write the first one
                            </button>
                        )}
                    </div>
                )}
            </section>

            {showForm && (
                <NoteForm
                    note={editing}
                    onClose={() => {
                        setShowForm(false);
                        setEditing(null);
                    }}
                    onSaved={handleSaved}
                />
            )}
        </PageShell>
    );
}

/** One paper slip on the board. */
function NoteCard({ note, canEdit, busy, onEdit, onDelete }) {
    const author = note.created_by_name;

    const posted = note.created_at
        ? new Date(note.created_at).toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
          })
        : "";

    return (
        <article
            className="note"
            data-color={note.color || undefined}
            data-pinned={note.is_pinned ? "true" : undefined}
        >
            <header className="note-head">
                <h3 className="note-title">{note.title}</h3>

                {note.is_pinned && (
                    <Pin className="note-pin" aria-label="Pinned" />
                )}
            </header>

            {note.body && <p className="note-body">{note.body}</p>}

            <footer className="note-foot">
                <span className="member">
                    <span
                        className="avatar avatar-xs"
                        aria-hidden="true"
                        data-color="gray"
                    >
                        {author ? initialsFromName(author) : "?"}
                    </span>
                    {author ?? "A removed member"}
                </span>

                <time dateTime={note.created_at} title={posted}>
                    {timeAgo(note.created_at)}
                </time>

                {note.expires_at && (
                    <span className="note-expiry">
                        <Clock aria-hidden="true" />
                        {note.is_expired
                            ? "Expired"
                            : `Until ${new Date(note.expires_at).toLocaleDateString(
                                  undefined,
                                  { month: "short", day: "numeric" }
                              )}`}
                    </span>
                )}
            </footer>

            {canEdit && (
                <div className="btn-row">
                    <button
                        className="btn btn-ghost btn-sm"
                        type="button"
                        onClick={() => onEdit(note)}
                        disabled={busy}
                    >
                        <Pencil size={14} />
                        Edit
                    </button>

                    <button
                        className="btn btn-ghost btn-sm"
                        type="button"
                        onClick={() => onDelete(note)}
                        disabled={busy}
                    >
                        <Trash2 size={14} />
                        {busy ? "Removing…" : "Take down"}
                    </button>
                </div>
            )}
        </article>
    );
}
