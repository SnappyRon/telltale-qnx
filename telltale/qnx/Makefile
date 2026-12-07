CC := qcc
TARGET := -Vgcc_ntoaarch64le
CPPFLAGS := -D_QNX_SOURCE -Iinclude -DTT_DEMO_BUILD # demo build: enables the console-only synthetic-week seeder (D-AI-01)
CFLAGS := -std=gnu17 -O2 -Wall -Wextra -Werror
BUILD := build
PROGRAMS := tt_detect locd gnss_sim tt_client crashd tt_super ttctl tt_httpd obd_gw obd_sim ble_sim tt_m2_probe tt_c5_probe tt_ai_probe tt_button # T-CORE-2 Part C/D/E; G1-02; R2-03/06; T-CORE-5

.PHONY: all clean
all: $(addprefix $(BUILD)/,$(PROGRAMS))

$(BUILD):
	mkdir -p $@

$(BUILD)/%.o: src/%.c include/telltale.h | $(BUILD)
	$(CC) $(TARGET) $(CPPFLAGS) $(CFLAGS) -MMD -MP -c $< -o $@

$(BUILD)/sha256.o: ../../qnx_core/src/sha256.c ../../qnx_core/include/cockpit.h | $(BUILD)
	$(CC) $(TARGET) $(CPPFLAGS) -I../../qnx_core/include $(CFLAGS) -c $< -o $@

$(BUILD)/locd: $(addprefix $(BUILD)/,locd.o common.o ipc.o events.o ledger.o sha256.o)
$(BUILD)/gnss_sim: $(addprefix $(BUILD)/,gnss_sim.o common.o ipc.o)
$(BUILD)/tt_client: $(addprefix $(BUILD)/,clients.o common.o)
$(BUILD)/crashd: $(addprefix $(BUILD)/,crashd.o common.o ipc.o)
$(BUILD)/tt_super: $(addprefix $(BUILD)/,tt_super.o common.o ipc.o events.o ledger.o sha256.o)
$(BUILD)/ttctl: $(addprefix $(BUILD)/,ttctl.o common.o ipc.o ledger.o sha256.o)
$(BUILD)/tt_httpd: $(addprefix $(BUILD)/,tt_httpd.o common.o ipc.o)
$(BUILD)/tt_httpd: LDLIBS := -lsocket
$(BUILD)/obd_gw: $(addprefix $(BUILD)/,obd_gw.o common.o events.o) # T-CORE-2 Part C/D
$(BUILD)/tt_ai_probe: $(addprefix $(BUILD)/,ai_probe.o common.o) # R2-03/06 test tool
$(BUILD)/tt_detect: $(addprefix $(BUILD)/,detect.o common.o events.o ledger.o sha256.o) # T-AI-1
$(BUILD)/obd_sim: $(addprefix $(BUILD)/,obd_sim.o common.o) # T-CORE-2 Part C/D
$(BUILD)/ble_sim: $(addprefix $(BUILD)/,ble_sim.o common.o events.o) # T-CORE-2 Part C/D
$(BUILD)/tt_m2_probe: $(addprefix $(BUILD)/,m2_probe.o common.o ipc.o)
$(BUILD)/tt_m2_probe: LDLIBS := -lsocket
$(BUILD)/tt_c5_probe: $(addprefix $(BUILD)/,c5_probe.o common.o ipc.o) # G1-02
$(BUILD)/tt_button: $(addprefix $(BUILD)/,tt_button.o common.o) # T-CORE-5: started by a person on the console, never by tt_super/deploy

$(addprefix $(BUILD)/,$(PROGRAMS)):
	$(CC) $(TARGET) $^ $(LDLIBS) -o $@

-include $(wildcard $(BUILD)/*.d)

clean:
	rm -rf $(BUILD)
