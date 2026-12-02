import unittest

from scripts.make_movie import build_film_project


class ScreenplayMotionTest(unittest.TestCase):
    def test_compile_keeps_feet_hands_and_local_cue_windows_separate(self):
        story = {"characters": [{"id": "Jo", "initial_position": [1, 0, 0], "initial_rotation_y": 1.2}],
                 "scenes": [{"actor_events": [
                     {"actor_id": "Jo", "action": "walk", "end_fraction": 0.5, "target_pos": [2, 0, 0]},
                     {"actor_id": "Jo", "action": "press", "start_fraction": 0.5, "action_beats": [
                         {"start": 0, "end": 1, "action": "press", "look_at_pos": [2.3, 1, 0], "contact_word": "click"}]},
                 ], "set_pieces": [{"kind": "gate", "primitives": [{"shape": "box", "motion": {
                     "start_fraction": 0.7, "end_fraction": 0.9, "offset": [0, 1, 0]}}]}],
                 "scene_effects": [{"kind": "rising_flood", "hold_end": False}]}]}
        film = build_film_project(story, "", [], 4)
        s = film["scenes"][0]
        walk, press = s["actorEvents"]
        self.assertEqual((walk["endTime"], press["startTime"], press["endTime"]), (2, 2, 4))
        self.assertEqual(walk["targetPos"], [2, 0, 0])
        for field in ("startPos", "targetPos", "equippedItem"):
            self.assertNotIn(field, press)
        self.assertEqual(press["actionBeats"][0]["lookAtPos"], [2.3, 1, 0])
        self.assertEqual(press["actionBeats"][0]["contactWord"], "click")
        self.assertEqual(film["characters"][0]["initialRotationY"], 1.2)
        self.assertEqual(s["setPieces"][0]["primitives"][0]["motion"], {"startFraction": 0.7, "endFraction": 0.9, "offset": [0, 1, 0]})
        self.assertIs(s["sceneEffects"][0]["holdEnd"], False)

    def test_realign_compiled_events_without_stretching_each_to_fill_the_scene(self):
        story = {"characters": [{"id": "Jo"}], "scenes": [{"startTime": 0, "endTime": 5, "actorEvents": [
            {"actorId": "Jo", "action": "wait", "startTime": 1, "endTime": 3},
            {"actorId": "Jo", "action": "point", "startTime": 3, "endTime": 5}]}]}
        events = build_film_project(story, "", [], 10)["scenes"][0]["actorEvents"]
        self.assertEqual([(e["startTime"], e["endTime"]) for e in events], [(2, 6), (6, 10)])
