# Build the QNX cockpit core for QNX 8.0 aarch64le.
# Run inside the licensed build container (from the repo root):
#   tools/qnx-docker.sh 'make -C archive/legacy-cockpit'
# Archived. sha256.c now lives in telltale/qnx/src and is shared from there.
CC      := qcc -Vgcc_ntoaarch64le
CFLAGS  := -O2 -g -Wall -Wextra -std=gnu17 -Iinclude -I../../telltale/qnx/include
OUT     := build/aarch64le
COMMON  := src/common.c ../../telltale/qnx/src/sha256.c
HDRS    := include/cockpit.h
BINS    := $(OUT)/cockpit_supervisor $(OUT)/vehicle_hub $(OUT)/sensor $(OUT)/rogue_ecu

all: $(BINS)

$(OUT):
	mkdir -p $@

$(OUT)/vehicle_hub: src/hub.c $(COMMON) $(HDRS) | $(OUT)
	$(CC) $(CFLAGS) -o $@ src/hub.c $(COMMON) -lsocket

$(OUT)/sensor: src/sensor.c $(COMMON) $(HDRS) | $(OUT)
	$(CC) $(CFLAGS) -o $@ src/sensor.c $(COMMON) -lm

$(OUT)/cockpit_supervisor: src/supervisor.c $(COMMON) $(HDRS) | $(OUT)
	$(CC) $(CFLAGS) -o $@ src/supervisor.c $(COMMON)

$(OUT)/rogue_ecu: src/rogue_ecu.c $(COMMON) $(HDRS) | $(OUT)
	$(CC) $(CFLAGS) -o $@ src/rogue_ecu.c $(COMMON)

clean:
	rm -rf build

.PHONY: all clean
