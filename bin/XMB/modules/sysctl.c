#include <libcdvd.h>
#include <kernel.h>

int sysctl_scmd(int cmd, void *in, int inlen, void *out)
{
    return sceCdApplySCmd((u8)cmd, in, (u16)inlen, out);
}

int sysctl_console_id(void *out)
{
    u32 result = 0;
    return sceCdReadConsoleID((unsigned char *)out, &result);
}

int sysctl_mechacon_ver(void *out)
{
    u32 result = 0;
    return sceCdMV((unsigned char *)out, &result);
}

int sysctl_poweroff(void)
{
    u32 result = 0;
    return sceCdPowerOff(&result);
}

int sysctl_reboot(void)
{
    _LoadExecPS2("rom0:OSDSYS", 0, NULL);
    return 0;
}

int _start(int argc, char *argv[])
{
    (void)argc;
    (void)argv;
    return 0;
}
