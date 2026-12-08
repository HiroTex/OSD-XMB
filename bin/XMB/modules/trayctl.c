#include <libcdvd.h>

int trayctl_req(int mode)
{
    u32 status = 0;
    return sceCdTrayReq(mode, &status);
}

int _start(int argc, char *argv[])
{
    return 0;
}
