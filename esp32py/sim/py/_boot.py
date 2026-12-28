import gc, vfs
from flashbdev import bdev

try:
    if bdev:
        # citiri de câte 1 KB: în emulator fiecare citire din flash costă mult, iar cu 32 de octeți pornirea ajungea la 10 s
        vfs.mount(vfs.VfsLfs2(bdev, readsize=1024), "/")
except OSError:
    import inisetup

    inisetup.setup()
    vfs.umount("/")
    vfs.mount(vfs.VfsLfs2(bdev, readsize=1024), "/")
import _sim

_sim.start()
import machine, os, builtins, _simb

try:
    os.remove("/.somn")
    machine._boot.DEEP = True
except OSError:
    pass
builtins._d, builtins._v = _simb.dbg, _simb.dbgv
gc.collect()
