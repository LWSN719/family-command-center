import { useEffect, useState } from "react";
import {
    Clock,
    Megaphone,
    Pencil,
    Pin,
    Plus,
    Trash2,
} from "lucide-react";

import PageShell from "../components/PageShell";
import SkeletonList from "../components/SkeletonList";
import NoteForm from "../components/board/NoteForm";
import { useAuth } from "../context/useAuth";

import { deleteNote, getNotes } from "../services/noteService";
import { listOf, readError } from "../utils/collections";
import { timeAgo } from "../utils/dates";
import { initialsFromName } from "../utils/profile";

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

        async function loadNotes() {
            setLoading(true);
            setError("");

            try {
                const data = await getNotes({
                    includeExpired: includeExpired,
                });

                if (!cancelled) {
                    setNotes(listOf(data));
                }
            } catch (err) {
                if (!cancelled) {
                    setError(
                        readError(err, "Couldn't load the board.")
                    );

                    setNotes([]);
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        loadNotes();

        return () => {
            cancelled = true;
        };
    }, [includeExpired]);

    function handleSaved(saved) {
        setNotes((previous) => {
            const exists = previous.some(
                (entry) => entry.id === saved.id
            );

            let next;

            if (exists) {
                next = previous.map((entry) => {
                    if (entry.id === saved.id) {
                        return saved;
                    }

                    return entry;
                });
            } else {
                next = [saved, ...previous];
            }

            next.sort((a, b) => {
                if (a.is_pinned !== b.is_pinned) {
                    if (a.is_pinned) {
                        return -1;
                    }

                    return 1;
                }

                const firstDate = a.created_at ?? "";
                const secondDate = b.created_at ?? "";

                return secondDate.localeCompare(firstDate);
            });

            return next;
        });

        setError("");
        setNotice(`Saved “${saved.title}”.`);
    }

    async function handleDelete(note) {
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
            setError(
                readError(err, "Couldn't take this notice down.")
            );
        } finally {
            setBusyId(null);
        }
    }

    function openNewNote() {
        setEditing(null);
        setShowForm(true);
    }

    function openEditNote(note) {
        setEditing(note);
        setShowForm(true);
    }

    function closeForm() {
        setShowForm(false);
        setEditing(null);
    }

    const pinnedCount = notes.filter(
        (note) => note.is_pinned
    ).length;

    let emptyMessage =
        "Nothing is up right now. A parent posts notices here.";

    if (isParent) {
        emptyMessage =
            "Post a notice and everyone in the household sees it.";
    } else if (includeExpired) {
        emptyMessage = "Nothing has been posted yet.";
    }

    let boardContent;

    if (loading) {
        boardContent = (
            <SkeletonList
                rows={4}
                grid
                label="Loading the board"
            />
        );
    } else if (notes.length > 0) {
        boardContent = (
            <div className="note-board">
                {notes.map((note) => (
                    <NoteCard
                        key={note.id}
                        note={note}
                        canEdit={isParent}
                        busy={busyId === note.id}
                        onEdit={openEditNote}
                        onDelete={handleDelete}
                    />
                ))}
            </div>
        );
    } else {
        boardContent = (
            <div className="empty">
                <Megaphone />

                <p className="empty-title">
                    The board is clear
                </p>

                <p className="empty-text">
                    {emptyMessage}
                </p>

                {isParent && (
                    <button
                        className="btn btn-primary btn-sm"
                        type="button"
                        onClick={openNewNote}
                    >
                        <Plus size={16} />
                        Write the first one
                    </button>
                )}
            </div>
        );
    }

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
                        onClick={openNewNote}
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
                        <span className="tile-count">
                            {notes.length}
                        </span>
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

                {boardContent}
            </section>

            {showForm && (
                <NoteForm
                    note={editing}
                    onClose={closeForm}
                    onSaved={handleSaved}
                />
            )}
        </PageShell>
    );
}

function NoteCard({ note, canEdit, busy, onEdit, onDelete }) {
    const author = note.created_by_name;

    let posted = "";

    if (note.created_at) {
        posted = new Date(note.created_at).toLocaleString(
            undefined,
            {
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
            }
        );
    }

    let expiryText = "";

    if (note.expires_at) {
        if (note.is_expired) {
            expiryText = "Expired";
        } else {
            const expiryDate = new Date(
                note.expires_at
            ).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
            });

            expiryText = `Until ${expiryDate}`;
        }
    }

    return (
        <article
            className="note"
            data-color={note.color || undefined}
            data-pinned={note.is_pinned ? "true" : undefined}
        >
            <header className="note-head">
                <h3 className="note-title">
                    {note.title}
                </h3>

                {note.is_pinned && (
                    <Pin
                        className="note-pin"
                        aria-label="Pinned"
                    />
                )}
            </header>

            {note.body && (
                <p className="note-body">
                    {note.body}
                </p>
            )}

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

                <time
                    dateTime={note.created_at}
                    title={posted}
                >
                    {timeAgo(note.created_at)}
                </time>

                {note.expires_at && (
                    <span className="note-expiry">
                        <Clock aria-hidden="true" />
                        {expiryText}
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
                        {busy ? "Removing..." : "Take down"}
                    </button>
                </div>
            )}
        </article>
    );
}