EE_ERL = trayctl.erl
EE_OBJS = trayctl.o

EE_INCS +=
EE_LDFLAGS += -L$(PS2SDK)/ee/lib -lcdvd

all: $(EE_OBJS)
	$(EE_CC) -mno-crt0 -nostartfiles -nostdlib $(EE_CFLAGS) -o $(EE_ERL) $(EE_OBJS) $(EE_LDFLAGS) -Wl,-r -Wl,-d
	$(EE_STRIP) --strip-unneeded -R .mdebug.eabi64 -R .reginfo -R .comment $(EE_ERL)

clean:
	rm -f $(EE_ERL) $(EE_OBJS)

include $(PS2SDK)/samples/Makefile.pref
include $(PS2SDK)/samples/Makefile.eeglobal
