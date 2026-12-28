import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

from catalog import CatalogConflict, MeetingCatalog
from room import Room


class CatalogTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name)/"room.sqlite"
        self.room = Room(self.path, "group")
        self.catalog = MeetingCatalog(self.room)
        self.actor = {"id":"first"}
        self.other = {"id":"second"}
        self.card = dict(title="讨论",start=100,end=101,kind="discussion",cities=[],join="",topic=None)

    def save(self,key,card,rev=0):
        return self.catalog.write(self.actor, {"key":key,"revision":rev,"card":card})

    def test_paged_retries_organization_and_visibility(self):
        for i in range(205):
            self.save(str(i),dict(self.card,topic="topic" if i==0 else None))
        first = self.catalog.page(self.other,0)
        self.assertEqual(len(first["items"]),200)
        self.assertTrue(first["more"])
        self.assertTrue(all("key" not in item for item in first["items"]))
        self.assertIsNone(first["items"][0]["card"]["topic"])
        self.assertEqual(len(self.catalog.page(self.other,first["after"])["items"]),5)
        self.room.save_finding(dict(topic="topic",version=1,title="主题",finding="验证通过",conditions="室温",next="复测一遍"))
        visible = self.catalog.page(self.other,0)
        self.assertGreater(visible["visibility"],first["visibility"])
        self.assertEqual(visible["items"][0]["card"]["topic"],"topic")
        self.room.save_finding(dict(topic="topic",version=1,withdraw=True))
        removed = self.catalog.page(self.other,0)
        self.assertGreater(removed["visibility"],visible["visibility"])
        self.assertIsNone(removed["items"][0]["card"]["topic"])
        self.assertEqual(MeetingCatalog(Room(self.path,"elsewhere")).page(self.actor,0)["items"],[])
        self.assertEqual(MeetingCatalog(Room(self.path,"group")).page(self.actor,0)["items"][0]["key"],"0")

    def test_concurrent_edits_and_withdrawals(self):
        with patch("catalog.time.time",return_value=1600000000):
            saved = self.save("local/key",self.card)
        self.assertEqual(saved,self.save("local/key",self.card))
        def update(title):
            try:
                return self.save("local/key",dict(self.card,title=title),saved["revision"])
            except CatalogConflict:
                return None
        with ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(update,["实验一","实验二"]))
        self.assertEqual(len([r for r in results if r]),1)
        latest=self.catalog.page(self.other,0)["items"][0]
        self.assertGreater(latest["seen"],latest["published"])
        with self.assertRaises(CatalogConflict):
            self.catalog.write(self.other,dict(key="local/key",revision=latest["revision"],card=None))
        self.save("local/key",None,latest["revision"])
        tomb=self.catalog.page(self.other,latest["revision"])["items"][0]
        self.assertIsNone(tomb["card"])
        self.assertEqual(tomb["id"],saved["id"])
