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

/**
 * The shopping list: a shared checklist, and as little else as possible.
 *
 * The whole page is one job -- type a thing, press Enter, check it off in
 * the shop -- so the add box is the first thing under the heading and the
 * only thing it asks for is a name. The model has `quantity` and `notes`
 * and the API still accepts both; an item that already carries a quantity
 * shows it. Nothing here makes anyone fill them in to buy milk.
 *
 * Two permissions, and they are not the usual split:
 *
 *   the list      parent-only. Creating, renaming and deleting a whole
 *                 list goes through ParentWritesViewSet.
 *   its items     EVERY member -- adding, ticking, un-ticking, removing.
 *                 ListItemViewSet deliberately does not inherit the
 *                 parent rule, because ticking things off is the job.
 *
 * "Clear collected" is therefore open to everyone too: it is a handful of
 * the same DELETE that each row's own bin already does, so hiding it from
 * a child would be a control the API does not have and does not want.
 */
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

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setLoading(true);
            setError("");

            try {
                const data = listOf(await getLists());
                if (cancelled) return;

                setLists(data);
                setSelectedId((previous) =>
                    previous && data.some((entry) => entry.id === previous)
                        ? previous
                        : (data[0]?.id ?? null)
                );
            } catch (err) {
                if (!cancelled) {
                    setError(readError(err, "Couldn't load your lists."));
                    setLists([]);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        load();

        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            if (selectedId == null) {
                setItems([]);
                return;
            }

            setItemsLoading(true);
            setError("");

            try {
                const data = listOf(await getListItems(selectedId));
                if (!cancelled) setItems(data);
            } catch (err) {
                if (!cancelled) {
                    setError(readError(err, "Couldn't load this list."));
                    setItems([]);
                }
            } finally {
                if (!cancelled) setItemsLoading(false);
            }
        };

        load();

        return () => {
            cancelled = true;
        };
    }, [selectedId]);

    const selected = lists.find((entry) => entry.id === selectedId) ?? null;

    /** Keep the switcher's counts in step with the rows on screen. */
    const applyItems = (updater) => {
        setItems((previous) => {
            const next = updater(previous);

            setLists((entries) =>
                entries.map((entry) =>
                    entry.id === selectedId
                        ? {
                              ...entry,
                              item_count: next.length,
                              done_count: next.filter((row) => row.is_done)
                                  .length,
                          }
                        : entry
                )
            );

            return next;
        });
    };

    // --- the checklist --------------------------------------------------

    const handleAdd = async (event) => {
        event.preventDefault();

        const name = newItem.trim();
        if (!name || selectedId == null || adding) return;

        /* Clear the box first. Someone adding a week's shopping types the
           next thing while this one is still in flight, and a box that
           only empties on the response eats what they typed. */
        setNewItem("");
        setAdding(true);
        setError("");
        setNotice("");

        try {
            const created = await addListItem(selectedId, { name });
            applyItems((previous) => [...previous, created]);
        } catch (err) {
            setNewItem(name);
            setError(readError(err, "Couldn't add that item."));
        } finally {
            setAdding(false);
        }
    };

    const handleToggle = async (item) => {
        const next = !item.is_done;

        setBusyId(item.id);
        setError("");

        /* Flip the box now rather than when the server answers. A list is
           ticked off a few items at a time, often on a phone in a shop,
           and a checkbox that does not move for a round trip reads as
           broken -- so people tap it again. The server's row replaces
           this one a moment later, and a failure puts it back, so the
           optimism is never load-bearing: `done_by` and `done_at` are
           still only ever what the server stamped. */
        applyItems((previous) =>
            previous.map((entry) =>
                entry.id === item.id ? { ...entry, is_done: next } : entry
            )
        );

        try {
            const updated = await setListItemDone(item.id, next);
            applyItems((previous) =>
                previous.map((entry) =>
                    entry.id === updated.id ? updated : entry
                )
            );
        } catch (err) {
            /* Put the tick back, and nothing else. Replacing the whole
               row with the snapshot taken at tap time would also undo a
               change that arrived from another phone meanwhile. */
            applyItems((previous) =>
                previous.map((entry) =>
                    entry.id === item.id
                        ? { ...entry, is_done: item.is_done }
                        : entry
                )
            );
            setError(readError(err, "Couldn't update that item."));
        } finally {
            setBusyId(null);
        }
    };

    const handleRemoveItem = async (item) => {
        setBusyId(item.id);
        setError("");

        try {
            await deleteListItem(item.id);
            applyItems((previous) =>
                previous.filter((entry) => entry.id !== item.id)
            );
        } catch (err) {
            setError(readError(err, "Couldn't remove that item."));
        } finally {
            setBusyId(null);
        }
    };

    const handleClearCollected = async (collected) => {
        if (!collected.length || clearing) return;

        setClearing(true);
        setError("");
        setNotice("");

        /* There is no bulk endpoint, and inventing one for this would be a
           backend change to save a few requests. allSettled instead, so a
           single failure clears everything that did go, rather than
           leaving the screen disagreeing with the database. */
        const results = await Promise.allSettled(
            collected.map((item) => deleteListItem(item.id))
        );

        const gone = new Set(
            collected
                .filter((_, index) => results[index].status === "fulfilled")
                .map((item) => item.id)
        );

        applyItems((previous) =>
            previous.filter((entry) => !gone.has(entry.id))
        );

        const failed = collected.length - gone.size;
        if (failed) {
            setError(
                failed === 1
                    ? "One item couldn't be cleared. It's still on the list."
                    : `${failed} items couldn't be cleared. They're still on the list.`
            );
        }

        setClearing(false);
    };

    // --- the lists themselves (parent-only) -----------------------------

    const handleListSaved = (saved) => {
        setLists((previous) =>
            previous.some((entry) => entry.id === saved.id)
                ? previous.map((entry) =>
                      entry.id === saved.id ? { ...entry, ...saved } : entry
                  )
                : [...previous, saved]
        );
        setSelectedId(saved.id);
        setError("");
        setNotice(`Saved “${saved.name}”.`);
    };

    const handleDeleteList = async (list) => {
        setBusyId(`list-${list.id}`);
        setError("");
        setNotice("");

        try {
            await deleteList(list.id);
            const remaining = lists.filter((entry) => entry.id !== list.id);
            setLists(remaining);
            if (selectedId === list.id) {
                setSelectedId(remaining[0]?.id ?? null);
            }
            setNotice(`Deleted “${list.name}”.`);
        } catch (err) {
            setError(readError(err, "Couldn't delete this list."));
        } finally {
            setBusyId(null);
        }
    };

    /* Outstanding first, collected underneath. The API orders the same way
       (ListItem.Meta.ordering starts with is_done), but splitting here as
       well is what makes a tick move the row immediately rather than at
       the next reload. */
    const outstanding = items.filter((item) => !item.is_done);
    const collected = items.filter((item) => item.is_done);

    return (
        <PageShell
            eyebrow="Household lists"
            title="Shopping lists"
            counts={{ lists: outstanding.length }}
            actions={
                isParent ? (
                    <div className="btn-row">
                        {selected && (
                            <>
                                <button
                                    className="btn btn-ghost btn-icon"
                                    type="button"
                                    onClick={() => {
                                        setEditingList(selected);
                                        setShowForm(true);
                                    }}
                                    aria-label={`Rename ${selected.name}`}
                                    title="Rename this list"
                                >
                                    <Pencil />
                                </button>

                                <button
                                    className="btn btn-ghost btn-icon"
                                    type="button"
                                    onClick={() => handleDeleteList(selected)}
                                    disabled={
                                        busyId === `list-${selected.id}`
                                    }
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
                            onClick={() => {
                                setEditingList(null);
                                setShowForm(true);
                            }}
                            disabled={loading}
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
                    <p className="empty-title">No lists yet</p>
                    <p className="empty-text">
                        {isParent
                            ? "Start one and everybody can add to it."
                            : "A parent starts a list. After that, anyone can add to it and check things off."}
                    </p>

                    {isParent && (
                        <button
                            className="btn btn-primary btn-sm"
                            type="button"
                            onClick={() => {
                                setEditingList(null);
                                setShowForm(true);
                            }}
                        >
                            <Plus size={16} />
                            Start a list
                        </button>
                    )}
                </div>
            ) : (
                <>
                    {/* Only worth drawing when there is a choice to make. */}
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
                                        onClick={() => setSelectedId(list.id)}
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
                            {/* The point of the page. First thing in the
                                box, submits on Enter, asks for a name and
                                nothing else. */}
                            <form className="list-add" onSubmit={handleAdd}>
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
                                    disabled={!newItem.trim()}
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
                                                    busy={busyId === item.id}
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
                                                    disabled={clearing}
                                                >
                                                    <Trash2 size={15} />
                                                    {clearing
                                                        ? "Clearing…"
                                                        : "Clear collected"}
                                                </button>
                                            </div>

                                            <ul className="checklist">
                                                {collected.map((item) => (
                                                    <ChecklistItem
                                                        key={item.id}
                                                        item={item}
                                                        busy={
                                                            busyId === item.id
                                                        }
                                                        onToggle={handleToggle}
                                                        onRemove={
                                                            handleRemoveItem
                                                        }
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
                    onClose={() => {
                        setShowForm(false);
                        setEditingList(null);
                    }}
                    onSaved={handleListSaved}
                />
            )}
        </PageShell>
    );
}

/**
 * One line on the list.
 *
 * The whole label is the hit target, not just the box, because this is
 * tapped one-handed while pushing a cart. `done_by_name` comes back
 * from the server on the transition, so the credit beside a collected
 * item is recorded fact rather than an assumption that it was whoever
 * happens to be looking.
 */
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
                <span className="check-item-meta">{item.done_by_name}</span>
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
