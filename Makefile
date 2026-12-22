UUID := lerd-glance@tristonarmstrong.github.io
DEST := $(HOME)/.local/share/gnome-shell/extensions/$(UUID)
FILES := metadata.json extension.js prefs.js stylesheet.css LICENSE lib icons schemas
PORT ?= 7099
SCENARIO ?= healthy-rich

.PHONY: test schemas pack install mock clean

test:
	bun test

schemas:
	glib-compile-schemas --strict schemas

pack:
	mkdir -p dist
	rm -f dist/$(UUID).shell-extension.zip
	gnome-extensions pack --force --out-dir=dist \
		--extra-source=lib --extra-source=icons --extra-source=LICENSE \
		--schema=schemas/org.gnome.shell.extensions.lerd-glance.gschema.xml .

install: schemas
	rm -rf "$(DEST)"
	mkdir -p "$(DEST)"
	cp -r $(FILES) "$(DEST)/"

mock:
	bun tools/mock-server.js --port $(PORT) --scenario $(SCENARIO)

clean:
	rm -rf dist schemas/gschemas.compiled
