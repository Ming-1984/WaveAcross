import json
import unittest
from unittest.mock import patch

from model_catalog import available_models


class ModelCatalogTests(unittest.TestCase):
    def test_each_provider_uses_only_its_own_key_and_catalog(self):
        for provider, expected_host in (("openai","api.openai.com"), ("anthropic","api.anthropic.com")):
            with self.subTest(provider=provider), patch("model_catalog.http.client.HTTPSConnection") as create:
                client=create.return_value
                response=client.getresponse.return_value
                response.status=200
                response.read.return_value=json.dumps({"data":[{"id":"allowed-text"},{"id":"allowed-text"},
                    {"id":"other-model","metadata":"private-account-data"},{"id":"bad\nname"}],"has_more":True}).encode()
                result=available_models({"provider":provider,"key":"qa-personal-key"})
                create.assert_called_once_with(expected_host,timeout=12)
                args, kwargs=client.request.call_args
                self.assertEqual(args,("GET","/v1/models?limit=100" if provider=="anthropic" else "/v1/models"))
                self.assertEqual(set(kwargs),{"headers"})
                self.assertNotIn("private-account-data",str(result))
                self.assertEqual(result,{"models":["allowed-text","other-model"],"more":True})
                client.close.assert_called_once()

    def test_harness_invalid_key_and_extra_payload_rejected_before_network(self):
        with patch("model_catalog.http.client.HTTPSConnection") as create:
            for data in ({"provider":"harness","key":"x"},{"provider":"openai","key":"bad key"},
                         {"provider":"openai","key":"x","org":"private"}):
                with self.assertRaises(ValueError):
                    available_models(data)
            create.assert_not_called()

    def test_rejection_returns_actionable_state(self):
        with patch("model_catalog.http.client.HTTPSConnection") as create:
            response=create.return_value.getresponse.return_value
            for status, reason in ((401,"auth"),(403,"forbidden"),(429,"rate_limit"),(302,"unavailable")):
                response.status=status
                self.assertEqual(available_models({"provider":"anthropic","key":"qa"}),{"error":reason})
            response.read.assert_not_called()
