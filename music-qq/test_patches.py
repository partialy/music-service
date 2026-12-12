"""Run against the extracted, patched upstream tree with its locked environment."""
import asyncio
import json
from pathlib import Path
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock

from fastapi import HTTPException
from pydantic import ValidationError
from qqmusic_api import Client, Credential
from qqmusic_api.core.exceptions import ApiDataError, ApiException
from qqmusic_api.core.response import build_result
from qqmusic_api.models.search import GeneralSearchResponse, SearchByTypeResponse, SearchSelector
from web.src.core.error_mapping import api_exception_status_code
from qqmusic_api.models.user import UserFavAlbumResponse
from web.src.modules.login import check_expired_adapter
from web.src.routing.executor import _wrap_success
from web.src.app import create_app


class PatchTests(unittest.TestCase):
    def test_comment_replies(self):
        spec = create_app().openapi()
        route = spec["paths"]["/song/{biz_id}/comments/replies"]["get"]
        required = {param["name"] for param in route["parameters"] if param["required"]}
        self.assertEqual(required, {"biz_id", "root_cm_id"})

        async def check():
            client = Client()
            try:
                root = "1!abc-XYZ*"
                cursor = "1704087653449784065"
                replies = client.comment.get_reply_comments
                first = replies(97773, root)
                self.assertEqual(first.method, "GetReplyCommentList")
                self.assertEqual(first.param["PageNum"], 0)
                self.assertEqual(first.param["RootCmId"], root)
                self.assertEqual(first.param["CmId"], root)
                second = replies(97773, root, page_num=2, last_comment_seq_no=cursor)
                self.assertEqual(second.param["PageNum"], 1)
                self.assertEqual(second.param["LastCommentSeqNo"], cursor)
                with self.assertRaises(ApiException):
                    replies(97773, root, page_num=2)
                with self.assertRaises(ApiException):
                    replies(97773, " ")
            finally:
                await client.close()
        asyncio.run(check())

    def test_search_response_compat(self):
        cases = json.loads(Path(__file__).with_name("search_response_regression.json").read_text(encoding="utf-8"))
        mapping = {0: ("song", "item_song"), 1: ("singer", "singer"),
                   2: ("album", "item_album"), 3: ("songlist", "item_songlist"),
                   4: ("mv", "item_mv"), 100: ("song", "item_song")}
        for case in cases:
            with self.subTest(case=case["name"]):
                t = case["type"]
                field, key = mapping[t]
                raw = case["data"]
                result = build_result(raw, GeneralSearchResponse if t == 100 else SearchByTypeResponse)
                bucket, expected = getattr(result, field), raw["body"][key]
                if t == 100:
                    bucket, expected = bucket.items, expected["items"]
                self.assertTrue(bucket)
                self.assertEqual(len(bucket), len(expected))

    def test_search_validation_boundary(self):
        with self.assertRaises(ValidationError):
            SearchSelector.model_validate({"name": "group"})
        raw = {"meta": {"searchid": "test", "perpage": 10, "nextpage": -1,
                        "estimate_sum": 1, "sum": 1}, "body": {"item_song": [{}]}}
        with self.assertRaises(ApiDataError) as error:
            build_result(raw, SearchByTypeResponse)
        self.assertEqual(api_exception_status_code(error.exception), 502)

    def test_search_type_extraction(self):
        async def check():
            client = Client()
            try:
                response = SearchByTypeResponse.model_construct(song=["song"], singer=["singer"])
                self.assertEqual(list(client.search.search_by_type("x", search_type=0).items_extractor(response)), ["song"])
                self.assertEqual(list(client.search.search_by_type("x", search_type=1).items_extractor(response)), ["singer"])
            finally:
                await client.close()
        asyncio.run(check())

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
