CERT_NONE, CERT_OPTIONAL, CERT_REQUIRED, PROTOCOL_TLS_CLIENT, PROTOCOL_TLS_SERVER = 0, 1, 2, 16, 17


def wrap_socket(s, *a, **k):
    s.tls = True
    s._open()
    return s


class SSLContext:
    def __init__(self, *a):
        self.verify_mode = 0

    def wrap_socket(self, s, **k):
        return wrap_socket(s)

    def load_verify_locations(self, *a, **k):
        pass

    def load_cert_chain(self, *a, **k):
        pass
