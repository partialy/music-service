"""Run against the extracted, patched upstream tree with its locked environment."""
import asyncio
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock

from fastapi import HTTPException
from pydantic import ValidationError
from qqmusic_api import Credential
from qqmusic_api.models.user import UserFavAlbumResponse
from web.src.modules.login import check_expired_adapter
from web.src.routing.executor import _wrap_success
from web.src.app import create_app


class PatchTests(unittest.TestCase):
    def test_empty_albums(self):
        base = {"number": 0, "hasmore": 0, "total": 0, "hide": False}
        for data in (base, {**base, "v_list": []}, {**base, "total": 10, "v_list": []}):
            result = UserFavAlbumResponse.model_validate(data)
            self.assertEqual(result.albums, [])
            self.assertEqual(result.failed_album_ids, [])

    def test_nonempty_and_errors(self):
        base = {"number": 1, "hasmore": 0, "total": 1, "hide": False}
        item = {"id": 1, "name": "example", "songnum": 1, "pubtime": 0, "ordertime": 0,
                "status": 0, "loc": 0, "v_singer": []}
        result = UserFavAlbumResponse.model_validate({**base, "v_list": [item], "v_failAlbumId": [99]})
        self.assertEqual(result.albums[0].id, 1)
        self.assertEqual(result.failed_album_ids, [99])
        for data in (base, {**base, "v_list": [{"id": 1}]}):
            with self.assertRaises(ValidationError):
                UserFavAlbumResponse.model_validate(data)

    def test_expiry(self):
        for expired in (True, False):
            mock = AsyncMock(return_value=expired)
            ctx = SimpleNamespace(credential=Credential(musicid=123, musickey="test"), execute_module=mock)
            result = asyncio.run(check_expired_adapter(ctx))
            self.assertEqual(_wrap_success(result).model_dump(), {"code": 0, "msg": "ok", "data": {"expired": expired}})
            mock.assert_awaited_once()
        # Preserve the existing success/failure behavior for other boolean operations.
        self.assertEqual(_wrap_success(True).code, 0)
        self.assertEqual(_wrap_success(False).code, -1)

    def test_missing_credential(self):
        mock = AsyncMock()
        with self.assertRaises(HTTPException) as error:
            asyncio.run(check_expired_adapter(SimpleNamespace(credential=None, execute_module=mock)))
        self.assertEqual(error.exception.status_code, 401)
        mock.assert_not_awaited()

    def test_openapi(self):
        spec = create_app().openapi()
        self.assertIn("CredentialExpiryData", str(spec["paths"]["/login/check_expired"]))
        self.assertEqual(spec["components"]["schemas"]["CredentialExpiryData"]["properties"]["expired"]["type"], "boolean")


if __name__ == "__main__":
    unittest.main(verbosity=2)
