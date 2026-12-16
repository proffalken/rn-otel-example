from fastapi.testclient import TestClient
from opentelemetry import trace
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

from rn_otel_api.main import app

TRACE_ID = "4bf92f3577b34da6a3ce929d0e0e4736"
PARENT_ID = "00f067aa0ba902b7"


def test_a_request_from_the_app_continues_its_trace():
    """The phone sends traceparent; the API's server span must join that trace."""
    exporter = InMemorySpanExporter()
    provider = TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    FastAPIInstrumentor.instrument_app(app, tracer_provider=provider)
    app.middleware_stack = None  # rebuilt on the next request, now with the OTel middleware
    try:
        TestClient(app).get("/health", headers={"traceparent": f"00-{TRACE_ID}-{PARENT_ID}-01"})
    finally:
        FastAPIInstrumentor.uninstrument_app(app)
        app.middleware_stack = None

    server = [s for s in exporter.get_finished_spans() if s.kind == trace.SpanKind.SERVER]
    assert len(server) == 1
    assert format(server[0].context.trace_id, "032x") == TRACE_ID
    assert format(server[0].parent.span_id, "016x") == PARENT_ID
    assert server[0].name == "GET /health"
