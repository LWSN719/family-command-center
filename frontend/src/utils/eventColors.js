/* The colors an event may be given.

   calendar_app.Event.color is a free CharField, and the stylesheet reads
   whatever is in it through the --event-color custom property. Offering a
   fixed palette rather than a color picker keeps the calendar on the
   household's own palette -- these are the token values from
   styles/tokens.css -- and keeps every stored value short and valid.

   An empty value means "no color of its own": the CSS default
   (--color-calendar) then applies. */
export const EVENT_COLORS = [
    { value: "", label: "Calendar blue", swatch: "#367593" },
    { value: "#3e7d67", label: "Pine" },
    { value: "#c9582f", label: "Clay" },
    { value: "#d68a12", label: "Marigold" },
    { value: "#76892f", label: "Olive" },
    { value: "#5191ae", label: "Sky" },
];

/* The colors a note may be given. note_app.Note.color is matched by
   styles/features/board.css on [data-color], so these are names, not
   hex -- the paper tint is a themed pair, light and dark. */
export const NOTE_COLORS = [
    { value: "", label: "Plain paper" },
    { value: "yellow", label: "Yellow" },
    { value: "green", label: "Green" },
    { value: "blue", label: "Blue" },
    { value: "pink", label: "Pink" },
    { value: "orange", label: "Orange" },
    { value: "gray", label: "Gray" },
];
