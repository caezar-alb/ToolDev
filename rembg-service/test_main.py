import io

import pytest
from fastapi.testclient import TestClient
from PIL import Image

import main


TOKEN = "test-secret-token-with-at-least-thirty-two-characters"


def make_png() -> bytes:
    image = Image.new("RGB", (8, 6), (30, 140, 220))
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("REMBG_SERVICE_TOKEN", TOKEN)
    monkeypatch.setenv("PRELOAD_MODEL", "false")
    main.get_session.cache_clear()
    monkeypatch.setattr(main, "new_session", lambda *args, **kwargs: object())
    try:
        with TestClient(main.app) as test_client:
            yield test_client
    finally:
        main.get_session.cache_clear()


def test_health_does_not_require_token(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["service"] == "tooldev-rembg"
    assert response.json()["model"] == "birefnet-general"
    assert response.json()["model_loaded"] is False


def test_rejects_missing_token(client):
    response = client.post(
        "/remove-background",
        content=make_png(),
        headers={"Content-Type": "image/png"},
    )
    assert response.status_code == 401


def test_rejects_unsupported_content_type(client):
    response = client.post(
        "/remove-background",
        content=b"not an image",
        headers={
            "Content-Type": "image/gif",
            "X-RemBG-Token": TOKEN,
        },
    )
    assert response.status_code == 415


def test_rejects_mismatched_file_type(client):
    response = client.post(
        "/remove-background",
        content=make_png(),
        headers={
            "Content-Type": "image/jpeg",
            "X-RemBG-Token": TOKEN,
        },
    )
    assert response.status_code == 400


def test_returns_rgba_png_and_passes_refinement_flag(client, monkeypatch):
    source = make_png()
    captured = {}

    def fake_remove(data, **kwargs):
        captured.update(kwargs)
        return data

    monkeypatch.setattr(main, "rembg_remove", fake_remove)
    response = client.post(
        "/remove-background",
        content=source,
        headers={
            "Content-Type": "image/png",
            "X-RemBG-Token": TOKEN,
            "X-RemBG-Refine": "1",
        },
    )

    assert response.status_code == 200
    assert response.headers["content-type"] == "image/png"
    assert response.headers["x-rembg-model"] == "birefnet-general"
    assert response.headers["x-rembg-refined"] == "1"
    assert captured["vitmatte"] is True
    assert captured["vitmatte_model"] == "small-distinctions-646"
    assert captured["decontaminate"] is True
    assert captured["post_process_mask"] is False

    with Image.open(io.BytesIO(response.content)) as output:
        assert output.mode == "RGBA"
        assert output.size == (8, 6)


def test_returns_png_without_vitmatte_when_refinement_is_disabled(client, monkeypatch):
    captured = {}

    def fake_remove(data, **kwargs):
        captured.update(kwargs)
        return data

    monkeypatch.setattr(main, "rembg_remove", fake_remove)
    response = client.post(
        "/remove-background",
        content=make_png(),
        headers={
            "Content-Type": "image/png",
            "X-RemBG-Token": TOKEN,
            "X-RemBG-Refine": "0",
        },
    )

    assert response.status_code == 200
    assert captured["vitmatte"] is False
    assert captured["vitmatte_model"] is None
