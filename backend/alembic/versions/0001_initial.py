"""Initial PostgreSQL schema, captured independently of future ORM changes."""

from alembic import op

revision = "0001"
down_revision = None


def upgrade() -> None:
    op.execute("""CREATE TABLE game (
	id SERIAL NOT NULL, 
	day INTEGER NOT NULL, 
	stage INTEGER NOT NULL, 
	created TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	updated TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	CHECK (id = 1 AND day > 0 AND stage BETWEEN 1 AND 3)
)""")
    op.execute("""CREATE TABLE product (
	id SERIAL NOT NULL, 
	name VARCHAR NOT NULL, 
	category VARCHAR NOT NULL, 
	cost INTEGER NOT NULL, 
	recommended INTEGER NOT NULL, 
	base FLOAT NOT NULL, 
	level INTEGER NOT NULL, 
	icon VARCHAR NOT NULL, 
	PRIMARY KEY (id), 
	CHECK (cost > 0 AND recommended > 0 AND base > 0), 
	UNIQUE (name)
)""")
    op.execute("""CREATE TABLE receipt (
	key VARCHAR(36) NOT NULL, 
	fingerprint VARCHAR NOT NULL, 
	response JSON NOT NULL, 
	PRIMARY KEY (key)
)""")
    op.execute("""CREATE TABLE store (
	id SERIAL NOT NULL, 
	game_id INTEGER NOT NULL, 
	name VARCHAR(60) NOT NULL, 
	level INTEGER NOT NULL, 
	balance BIGINT NOT NULL, 
	capacity INTEGER NOT NULL, 
	PRIMARY KEY (id), 
	CHECK (balance >= 0 AND capacity > 0 AND level IN (1,2)), 
	FOREIGN KEY(game_id) REFERENCES game (id) ON DELETE CASCADE
)""")
    op.execute("""CREATE INDEX ix_store_game_id ON store (game_id)""")
    op.execute("""CREATE TABLE inventory (
	store_id INTEGER NOT NULL, 
	product_id INTEGER NOT NULL, 
	qty INTEGER NOT NULL, 
	price INTEGER NOT NULL, 
	multiplier FLOAT NOT NULL, 
	observations INTEGER NOT NULL, 
	reset_after INTEGER NOT NULL, 
	updated_day INTEGER NOT NULL, 
	PRIMARY KEY (store_id, product_id), 
	CHECK (qty >= 0 AND price > 0 AND multiplier BETWEEN 0.5 AND 2), 
	FOREIGN KEY(store_id) REFERENCES store (id) ON DELETE CASCADE, 
	FOREIGN KEY(product_id) REFERENCES product (id)
)""")
    op.execute("""CREATE TABLE operation (
	id SERIAL NOT NULL, 
	store_id INTEGER NOT NULL, 
	day INTEGER NOT NULL, 
	kind VARCHAR NOT NULL, 
	source VARCHAR NOT NULL, 
	delta BIGINT NOT NULL, 
	amount BIGINT NOT NULL, 
	note VARCHAR NOT NULL, 
	related_id INTEGER, 
	created TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	CHECK (amount = abs(delta)), 
	FOREIGN KEY(store_id) REFERENCES store (id) ON DELETE CASCADE, 
	FOREIGN KEY(related_id) REFERENCES operation (id) ON DELETE SET NULL
)""")
    op.execute("""CREATE INDEX ix_operation_store_id ON operation (store_id)""")
    op.execute("""CREATE INDEX ix_operation_store_day ON operation (store_id, day, id)""")
    op.execute("""CREATE TABLE rule (
	id SERIAL NOT NULL, 
	store_id INTEGER NOT NULL, 
	product_id INTEGER NOT NULL, 
	threshold INTEGER NOT NULL, 
	batch INTEGER NOT NULL, 
	active BOOLEAN NOT NULL, 
	created TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	updated TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (store_id, product_id), 
	CHECK (threshold > 0 AND batch > 0), 
	FOREIGN KEY(store_id) REFERENCES store (id) ON DELETE CASCADE, 
	FOREIGN KEY(product_id) REFERENCES product (id)
)""")
    op.execute("""CREATE INDEX ix_rule_store_id ON rule (store_id)""")
    op.execute("""CREATE TABLE adaptation_event (
	id SERIAL NOT NULL, 
	store_id INTEGER NOT NULL, 
	product_id INTEGER NOT NULL, 
	day INTEGER NOT NULL, 
	kind VARCHAR NOT NULL, 
	previous FLOAT NOT NULL, 
	current FLOAT NOT NULL, 
	evidence JSON NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(store_id) REFERENCES store (id) ON DELETE CASCADE, 
	FOREIGN KEY(product_id) REFERENCES product (id)
)""")
    op.execute("""CREATE INDEX ix_adaptation_event_store_id ON adaptation_event (store_id)""")
    op.execute("""CREATE TABLE item (
	id SERIAL NOT NULL, 
	operation_id INTEGER NOT NULL, 
	product_id INTEGER NOT NULL, 
	qty INTEGER NOT NULL, 
	price INTEGER NOT NULL, 
	cost INTEGER NOT NULL, 
	stock_delta INTEGER NOT NULL, 
	total BIGINT NOT NULL, 
	PRIMARY KEY (id), 
	CHECK (qty > 0 AND price > 0 AND cost > 0 AND abs(stock_delta)=qty AND total=qty::bigint*price), 
	FOREIGN KEY(operation_id) REFERENCES operation (id) ON DELETE CASCADE, 
	FOREIGN KEY(product_id) REFERENCES product (id)
)""")
    op.execute("""CREATE INDEX ix_item_operation_id ON item (operation_id)""")
    op.execute("""CREATE INDEX ix_item_product_id ON item (product_id)""")
    op.execute("""CREATE TABLE customer (
	id SERIAL NOT NULL, 
	store_id INTEGER NOT NULL, 
	day INTEGER NOT NULL, 
	name VARCHAR NOT NULL, 
	status VARCHAR NOT NULL, 
	operation_id INTEGER, 
	PRIMARY KEY (id), 
	FOREIGN KEY(store_id) REFERENCES store (id) ON DELETE CASCADE, 
	FOREIGN KEY(operation_id) REFERENCES operation (id) ON DELETE SET NULL
)""")
    op.execute("""CREATE INDEX ix_customer_store_status ON customer (store_id, status)""")
    op.execute("""CREATE INDEX ix_customer_store_id ON customer (store_id)""")
    op.execute("""CREATE TABLE automation_event (
	id SERIAL NOT NULL, 
	store_id INTEGER NOT NULL, 
	rule_id INTEGER, 
	product_id INTEGER NOT NULL, 
	day INTEGER NOT NULL, 
	before INTEGER NOT NULL, 
	after INTEGER NOT NULL, 
	cost INTEGER NOT NULL, 
	reason VARCHAR NOT NULL, 
	operation_id INTEGER, 
	PRIMARY KEY (id), 
	FOREIGN KEY(store_id) REFERENCES store (id) ON DELETE CASCADE, 
	FOREIGN KEY(rule_id) REFERENCES rule (id) ON DELETE SET NULL, 
	FOREIGN KEY(product_id) REFERENCES product (id), 
	FOREIGN KEY(operation_id) REFERENCES operation (id) ON DELETE SET NULL
)""")
    op.execute("""CREATE INDEX ix_automation_event_store_id ON automation_event (store_id)""")
    op.execute("""CREATE TABLE request_line (
	id SERIAL NOT NULL, 
	customer_id INTEGER NOT NULL, 
	product_id INTEGER NOT NULL, 
	requested INTEGER NOT NULL, 
	sold INTEGER NOT NULL, 
	reason VARCHAR NOT NULL, 
	PRIMARY KEY (id), 
	CHECK (requested > 0 AND sold BETWEEN 0 AND requested), 
	FOREIGN KEY(customer_id) REFERENCES customer (id) ON DELETE CASCADE, 
	FOREIGN KEY(product_id) REFERENCES product (id)
)""")
    op.execute("""CREATE INDEX ix_request_line_customer_id ON request_line (customer_id)""")


def downgrade() -> None:
    op.drop_table("request_line")
    op.drop_table("item")
    op.drop_table("customer")
    op.drop_table("automation_event")
    op.drop_table("rule")
    op.drop_table("operation")
    op.drop_table("inventory")
    op.drop_table("adaptation_event")
    op.drop_table("store")
    op.drop_table("receipt")
    op.drop_table("product")
    op.drop_table("game")
