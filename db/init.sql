-- Runs once, when the postgres volume is first created.
CREATE TABLE items (
    id       integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name     text    NOT NULL,
    quantity integer NOT NULL
);

INSERT INTO items (name, quantity) VALUES
    ('Resistor 10k', 250),
    ('Capacitor 100nF', 120),
    ('LED red', 40),
    ('ESP32 dev board', 6),
    ('Jumper wires', 300);
