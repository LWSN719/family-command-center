import { useEffect, useState } from "react";
import { Pencil, Plus, ShoppingCart, Trash2 } from "lucide-react";

import PageShell from "../components/PageShell";
import SkeletonList from "../components/SkeletonList";
import ListForm from "../components/lists/ListForm";
import { useAuth } from "../context/useAuth";

import {
    addListItem,
    deleteList,
    deleteListItem,
    getListItems,
    getLists,
    setListItemDone,
} from "../services/listService";

import { listOf, readError } from "../utils/collections";

export default function Lists() {
    const { user } = useAuth();
    const isParent = user.role === "parent";

    const [lists, setLists] = useState([]);
    const [selectedId, setSelectedId] = useState(null);
    const [items, setItems] = useState([]);

    const [loading, setLoading] = useState(true);
    const [itemsLoading, setItemsLoading] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busyId, setBusyId] = useState(null);

    const [newItem, setNewItem] = useState("");
    const [adding, setAdding] = useState(false);
    const [clearing, setClearing] = useState(false);

    const [showForm, setShowForm] = useState(false);
    const [editingList, setEditingList] = useState(null);

    const mutationBusy =
        adding || clearing || busyId !== null;

    const controlsDisabled = mutationBusy || itemsLoading;

    useEffect(() => {
        let cancelled = false;

        async function loadLists() {
            setLoading(true);
            setError("");

            try {
                const data = listOf(await getLists());

                if (cancelled) {
                    return;
                }

                setLists(data);

                setSelectedId((previous) => {
                    const exists = data.some(
                        (entry) => entry.id === previous
                    );

                    if (previous && exists) {
                        return previous;
                    }

                    if (data.length > 0) {
                        return data[0].id;
                    }

                    return null;
                });
            } catch (err) {
                if (!cancelled) {
                    setError(
                        readError(err, "Couldn't load your lists.")
                    );

                    setLists([]);
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        loadLists();

        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        let cancelled = false;

        async function loadItems() {
            if (selectedId == null) {
                setItems([]);
                setItemsLoading(false);
                return;
            }

            setItemsLoading(true);
            setError("");

            try {
                const data = listOf(
                    await getListItems(selectedId)
                );

                if (!cancelled) {
                    setItems(data);
                }
            } catch (err) {
                if (!cancelled) {
                    setError(
                        readError(err, "Couldn't load this list.")
                    );

                    setItems([]);
                }
            } finally {
                if (!cancelled) {
                    setItemsLoading(false);
                }
            }
        }

        loadItems();

        return () => {
            cancelled = true;
        };
    }, [selectedId]);

    const selected = lists.find(
        (entry) => entry.id === selectedId
    ) ?? null;

    function applyItems(updatedItems) {
        setItems(updatedItems);

        const doneCount = updatedItems.filter(
            (item) => item.is_done
        ).length;

        setLists((previous) =>
            previous.map((entry) => {
                if (entry.id === selectedId) {
                    return {
                        ...entry,
                        item_count: updatedItems.length,
                        done_count: doneCount,
                    };
                }

                return entry;
            })
        );
    }

    async function handleAdd(event) {
        event.preventDefault();

        const name = newItem.trim();

        if (!name || selectedId == null || controlsDisabled) {
            return;
        }

        setNewItem("");
        setAdding(true);
        setError("");
        setNotice("");

        try {
            const created = await addListItem(selectedId, {
                name: name,
            });

            applyItems([...items, created]);
        } catch (err) {
            setNewItem((previous) => previous || name);

            setError(
                readError(err, "Couldn't add that item.")
            );
        } finally {
            setAdding(false);
        }
    }

    async function handleToggle(item) {
        if (controlsDisabled) {
            return;
        }

        const nextStatus = !item.is_done;
        const originalItems = items;

        setBusyId(item.id);
        setError("");

        const updatedItems = items.map((entry) => {
            if (entry.id === item.id) {
                return {
                    ...entry,
                    is_done: nextStatus,
                };
            }

            return entry;
        });

        applyItems(updatedItems);

        try {
            const updated = await setListItemDone(
                item.id,
                nextStatus
            );

            const confirmedItems = updatedItems.map((entry) => {
                if (entry.id === updated.id) {
                    return updated;
                }

                return entry;
            });

            applyItems(confirmedItems);
        } catch (err) {
            applyItems(originalItems);

            setError(
                readError(err, "Couldn't update that item.")
            );
        } finally {
            setBusyId(null);
        }
    }

    async function handleRemoveItem(item) {
        if (controlsDisabled) {
            return;
        }

        setBusyId(item.id);
        setError("");

        try {
            await deleteListItem(item.id);

            const remaining = items.filter(
                (entry) => entry.id !== item.id
            );

            applyItems(remaining);
        } catch (err) {
            setError(
                readError(err, "Couldn't remove that item.")
            );
        } finally {
            setBusyId(null);
        }
    }

    async function handleClearCollected(collected) {
        if (collected.length === 0 || controlsDisabled) {
            return;
        }

        setClearing(true);
        setError("");
        setNotice("");

        try {
            const requests = collected.map(
                (item) => deleteListItem(item.id)
            );

            const results = await Promise.allSettled(requests);

            const deletedIds = [];

            for (let i = 0; i < results.length; i++) {
                if (results[i].status === "fulfilled") {
                    deletedIds.push(collected[i].id);
                }
            }

            const remaining = items.filter(
                (entry) => !deletedIds.includes(entry.id)
            );

            applyItems(remaining);

            const failed = collected.length - deletedIds.length;

            if (failed === 1) {
                setError(
                    "One item couldn't be cleared. It's still on the list."
                );
            } else if (failed > 1) {
                setError(
                    `${failed} items couldn't be cleared. They're still on the list.`
                );
            }
        } catch (err) {
            setError(
                readError(err, "Couldn't clear collected items.")
            );
        } finally {
            setClearing(false);
        }
    }

    function handleListSaved(saved) {
        setLists((previous) => {
            const exists = previous.some(
                (entry) => entry.id === saved.id
            );

            if (exists) {
                return previous.map((entry) => {
                    if (entry.id === saved.id) {
                        return {
                            ...entry,
                            ...saved,
                        };
                    }

                    return entry;
                });
            }

            return [...previous, saved];
        });

        setSelectedId(saved.id);
        setError("");
        setNotice(`Saved “${saved.name}”.`);
    }

    async function handleDeleteList(list) {
        if (controlsDisabled) {
            return;
        }

        setBusyId(`list-${list.id}`);
        setError("");
        setNotice("");

        try {
            await deleteList(list.id);

            const remaining = lists.filter(
                (entry) => entry.id !== list.id
            );

            setLists(remaining);

            if (selectedId === list.id) {
                if (remaining.length > 0) {
                    setSelectedId(remaining[0].id);
                } else {
                    setSelectedId(null);
                }
            }

            setNotice(`Deleted “${list.name}”.`);
        } catch (err) {
            setError(
                readError(err, "Couldn't delete this list.")
            );
        } finally {
            setBusyId(null);
        }
    }

    function openNewList() {
        setEditingList(null);
        setShowForm(true);
    }

    function openEditList(list) {
        setEditingList(list);
        setShowForm(true);
    }

    function closeForm() {
        setShowForm(false);
        setEditingList(null);
    }

    function selectList(listId) {
        if (mutationBusy || selectedId === listId) {
            return;
        }

        setItems([]);
        setItemsLoading(true);
        setSelectedId(listId);
    }

    const outstanding = items.filter(
        (item) => !item.is_done
    );

    const collected = items.filter(
        (item) => item.is_done
    );

    return (
        <PageShell
            eyebrow="Household lists"
            title="Shopping lists"
            counts={{
                lists: outstanding.length,
            }}
            actions={
                isParent ? (
                    <div className="btn-row">
                        {selected && (
                            <>
                                <button
                                    className="btn btn-ghost btn-icon"
                                    type="button"
                                    onClick={() => openEditList(selected)}
                                    disabled={controlsDisabled}
                                    aria-label={`Rename ${selected.name}`}
                                    title="Rename this list"
                                >
                                    <Pencil />
                                </button>

                                <button
                                    className="btn btn-ghost btn-icon"
                                    type="button"
                                    onClick={() => handleDeleteList(selected)}
                                    disabled={controlsDisabled}
                                    aria-label={`Delete ${selected.name}`}
                                    title="Delete this list"
                                >
                                    <Trash2 />
                                </button>
                            </>
                        )}

                        <button
                            className="btn btn-primary"
                            type="button"
                            onClick={openNewList}
                            disabled={loading || controlsDisabled}
                        >
                            <Plus size={16} />
                            New list
                        </button>
                    </div>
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

            {loading ? (
                <SkeletonList rows={4} label="Loading your lists" />
            ) : !selected ? (
                <div className="empty">
                    <ShoppingCart />

                    <p className="empty-title">
                        No lists yet
                    </p>

                    <p className="empty-text">
                        {isParent
                            ? "Start one and everybody can add to it."
                            : "A parent starts a list. After that, anyone can add to it and check things off."}
                    </p>

                    {isParent && (
                        <button
                            className="btn btn-primary btn-sm"
                            type="button"
                            onClick={openNewList}
                        >
                            <Plus size={16} />
                            Start a list
                        </button>
                    )}
                </div>
            ) : (
                <>
                    {lists.length > 1 && (
                        <div
                            className="tabs tone-lists"
                            role="tablist"
                            aria-label="Your lists"
                        >
                            {lists.map((list) => {
                                const open = Math.max(
                                    0,
                                    (list.item_count ?? 0) -
                                        (list.done_count ?? 0)
                                );

                                return (
                                    <button
                                        key={list.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={list.id === selectedId}
                                        onClick={() => selectList(list.id)}
                                        disabled={mutationBusy}
                                    >
                                        {list.name}

                                        {open > 0 && (
                                            <span className="tab-count">
                                                {open}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    <section className="tile tone-lists">
                        <header className="tile-head">
                            <h2 className="tile-title">
                                <ShoppingCart aria-hidden="true" />{" "}
                                {selected.name}
                            </h2>

                            <span className="tile-rule" />

                            <span className="tile-meta">
                                {items.length === 0
                                    ? "Nothing on it yet"
                                    : `${collected.length} of ${items.length} collected`}
                            </span>
                        </header>

                        <div className="panel">
                            <form
                                className="list-add"
                                onSubmit={handleAdd}
                            >
                                <label
                                    className="sr-only"
                                    htmlFor="list-new-item"
                                >
                                    Add an item to {selected.name}
                                </label>

                                <input
                                    className="input"
                                    id="list-new-item"
                                    type="text"
                                    value={newItem}
                                    onChange={(event) =>
                                        setNewItem(event.target.value)
                                    }
                                    maxLength={200}
                                    placeholder={`Add to ${selected.name}`}
                                    autoComplete="off"
                                    enterKeyHint="done"
                                />

                                <button
                                    className="btn btn-primary"
                                    type="submit"
                                    disabled={
                                        !newItem.trim() ||
                                        controlsDisabled
                                    }
                                >
                                    <Plus size={18} />
                                    Add
                                </button>
                            </form>

                            {itemsLoading ? (
                                <div className="panel-body">
                                    <SkeletonList
                                        rows={4}
                                        label="Loading this list"
                                    />
                                </div>
                            ) : (
                                <>
                                    {outstanding.length > 0 && (
                                        <ul className="checklist">
                                            {outstanding.map((item) => (
                                                <ChecklistItem
                                                    key={item.id}
                                                    item={item}
                                                    busy={controlsDisabled}
                                                    onToggle={handleToggle}
                                                    onRemove={handleRemoveItem}
                                                />
                                            ))}
                                        </ul>
                                    )}

                                    {items.length === 0 && (
                                        <div className="panel-body">
                                            <div className="empty">
                                                <ShoppingCart />

                                                <p className="empty-title">
                                                    Nothing on this list
                                                </p>

                                                <p className="empty-text">
                                                    Type the first thing
                                                    above. Anyone in the
                                                    household can add to it.
                                                </p>
                                            </div>
                                        </div>
                                    )}

                                    {outstanding.length === 0 &&
                                        items.length > 0 && (
                                            <div className="panel-body">
                                                <div className="empty">
                                                    <ShoppingCart />

                                                    <p className="empty-title">
                                                        All collected
                                                    </p>

                                                    <p className="empty-text">
                                                        Everything on this
                                                        list is in the cart.
                                                    </p>
                                                </div>
                                            </div>
                                        )}

                                    {collected.length > 0 && (
                                        <>
                                            <div className="checklist-sep">
                                                <span>
                                                    Collected ·{" "}
                                                    {collected.length}
                                                </span>

                                                <button
                                                    className="btn btn-ghost btn-sm"
                                                    type="button"
                                                    onClick={() =>
                                                        handleClearCollected(
                                                            collected
                                                        )
                                                    }
                                                    disabled={controlsDisabled}
                                                >
                                                    <Trash2 size={15} />

                                                    {clearing
                                                        ? "Clearing..."
                                                        : "Clear collected"}
                                                </button>
                                            </div>

                                            <ul className="checklist">
                                                {collected.map((item) => (
                                                    <ChecklistItem
                                                        key={item.id}
                                                        item={item}
                                                        busy={controlsDisabled}
                                                        onToggle={handleToggle}
                                                        onRemove={handleRemoveItem}
                                                    />
                                                ))}
                                            </ul>
                                        </>
                                    )}
                                </>
                            )}
                        </div>
                    </section>
                </>
            )}

            {showForm && (
                <ListForm
                    list={editingList}
                    onClose={closeForm}
                    onSaved={handleListSaved}
                />
            )}
        </PageShell>
    );
}

function ChecklistItem({ item, busy, onToggle, onRemove }) {
    return (
        <li className="check-item" data-done={String(item.is_done)}>
            <label className="check-item-label">
                <input
                    type="checkbox"
                    checked={item.is_done}
                    onChange={() => onToggle(item)}
                    disabled={busy}
                />

                <span className="check-item-text">
                    {item.name}
                    {item.quantity ? ` (${item.quantity})` : ""}
                </span>
            </label>

            {item.is_done && item.done_by_name && (
                <span className="check-item-meta">
                    {item.done_by_name}
                </span>
            )}

            <button
                className="btn btn-ghost btn-icon check-item-remove"
                type="button"
                onClick={() => onRemove(item)}
                aria-label={`Remove ${item.name}`}
                title="Remove"
                disabled={busy}
            >
                <Trash2 />
            </button>
        </li>
    );
}