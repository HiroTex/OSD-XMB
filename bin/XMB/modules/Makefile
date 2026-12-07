EE_ERLS = trayctl.erl sysctl.erl
EE_OBJS = trayctl.o sysctl.o

EE_INCS +=
EE_LDFLAGS += -L$(PS2SDK)/ee/lib -lcdvd -lkernel

all: $(EE_OBJS) $(EE_ERLS)

trayctl.erl: trayctl.o
	$(EE_CC) -nostartfiles -nostdlib $(EE_CFLAGS) -o $@ $< $(EE_LDFLAGS) -Wl,-r -Wl,-d
	$(EE_STRIP) --strip-unneeded -R .mdebug.eabi64 -R .reginfo -R .comment $@

sysctl.erl: sysctl.o
	$(EE_CC) -nostartfiles -nostdlib $(EE_CFLAGS) -o $@ $< $(EE_LDFLAGS) -Wl,-r -Wl,-d
	$(EE_STRIP) --strip-unneeded -R .mdebug.eabi64 -R .reginfo -R .comment $@

clean:
	rm -f $(EE_ERLS) $(EE_OBJS)

include $(PS2SDK)/samples/Makefile.pref
include $(PS2SDK)/samples/Makefile.eeglobal
