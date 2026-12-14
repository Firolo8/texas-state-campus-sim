"""Tests for tools/fetch_campus.py: river lines become water areas, and a failed fetch writes nothing.

  python3 -m unittest tests/test_fetch_campus.py -v
"""
import importlib.util, os, sys, tempfile, unittest
from unittest import mock

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
_spec = importlib.util.spec_from_file_location('fc', os.path.join(ROOT, 'tools', 'fetch_campus.py'))
fc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(fc)


class BufferLine(unittest.TestCase):
    def test_straight_line_gives_rectangle_of_width(self):
        r = fc.buffer_line([(0, 0), (100, 0)], 20)
        self.assertGreater(fc.signed_area(r), 0)
        self.assertAlmostEqual(abs(fc.signed_area(r)), 2000, delta=1)

    def test_duplicate_points_ignored(self):
        r = fc.buffer_line([(0, 0), (0, 0), (50, 0), (50, 0)], 10)
        self.assertAlmostEqual(abs(fc.signed_area(r)), 500, delta=1)

    def test_single_point_returns_empty(self):
        self.assertEqual(fc.buffer_line([(5, 5), (5, 5)], 10), [])

    def test_bend_keeps_positive_area_and_contains_centreline(self):
        r = fc.buffer_line([(0, 0), (50, 0), (50, 50)], 10)
        self.assertGreater(fc.signed_area(r), 0)
        self.assertTrue(fc.point_in_rings([r], 25, 0))
        self.assertTrue(fc.point_in_rings([r], 50, 25))

    def test_reversed_line_still_positive(self):
        self.assertGreater(fc.signed_area(fc.buffer_line([(100, 0), (0, 0)], 20)), 0)


def bake_small(river, water_area):
    """A 3-node river running west to east through a ~220 m bbox around (0, 0); optionally a lake drawn around it."""
    d = 0.0008  # ~89 m
    els = [{'type': 'node', 'id': 1, 'lat': 0.0, 'lon': -d}, {'type': 'node', 'id': 2, 'lat': 0.0001, 'lon': 0.0},
           {'type': 'node', 'id': 3, 'lat': 0.0, 'lon': d}]
    if river:
        els.append({'type': 'way', 'id': 10, 'nodes': [1, 2, 3], 'tags': {'waterway': 'river', 'name': 'San Marcos River'}})
    if water_area:
        els += [{'type': 'node', 'id': 20 + i, 'lat': la, 'lon': lo}
                for i, (la, lo) in enumerate([(-0.0004, -0.0009), (-0.0004, 0.0009), (0.0004, 0.0009), (0.0004, -0.0009)])]
        els.append({'type': 'way', 'id': 11, 'nodes': [20, 21, 22, 23, 20], 'tags': {'natural': 'water'}})
    return fc.bake({'elements': els}, fc.Proj(0, 0), [-0.001, -0.001, 0.001, 0.001], 't', 8, lambda *a: None)


class BakeRiver(unittest.TestCase):
    def test_river_line_becomes_water_area(self):
        areas = bake_small(river=True, water_area=False)['areas']
        self.assertEqual([a['k'] for a in areas], ['water'])
        self.assertEqual(areas[0].get('name'), 'San Marcos River')

    def test_river_already_covered_by_water_area_is_not_duplicated(self):
        areas = bake_small(river=True, water_area=True)['areas']
        self.assertEqual(len([a for a in areas if a['k'] == 'water']), 1)

    def test_river_width_tag_used(self):
        small = bake_small(river=True, water_area=False)['areas'][0]['rings'][0]
        ring = list(zip(small[::2], small[1::2]))
        self.assertAlmostEqual(abs(fc.signed_area(ring)) / 178, fc.RIVER_W, delta=3)  # area / length ~ width

    def test_creek_tagged_as_river_is_narrow(self):
        # Sessom Creek on campus is tagged waterway=river; it must not come out as wide as the San Marcos
        osm = {'elements': [{'type': 'node', 'id': 1, 'lat': 0.0, 'lon': -0.0008}, {'type': 'node', 'id': 2, 'lat': 0.0, 'lon': 0.0008},
                            {'type': 'way', 'id': 10, 'nodes': [1, 2], 'tags': {'waterway': 'river', 'name': 'Sessom Creek'}}]}
        f = fc.bake(osm, fc.Proj(0, 0), [-0.001, -0.001, 0.001, 0.001], 't', 8, lambda *a: None)['areas'][0]['rings'][0]
        self.assertAlmostEqual(abs(fc.signed_area(list(zip(f[::2], f[1::2])))) / 178, fc.CREEK_W, delta=1)


class AtomicWrite(unittest.TestCase):
    def test_failed_overpass_leaves_no_output(self):
        with tempfile.TemporaryDirectory() as tmp, \
             mock.patch.object(fc, 'OUT', tmp), \
             mock.patch.object(fc, 'overpass', side_effect=RuntimeError('busy')), \
             mock.patch.object(sys, 'argv', ['fetch_campus.py', '--name', 't', '--bbox', '0,0,0.001,0.001']):
            with self.assertRaises(RuntimeError):
                fc.main()
            self.assertEqual(os.listdir(tmp), [])

    def test_overpass_url_option_is_passed(self):
        seen = {}
        def fake(s, w, n, e, url=None):
            seen['url'] = url
            return {'elements': []}
        with tempfile.TemporaryDirectory() as tmp, \
             mock.patch.object(fc, 'OUT', tmp), mock.patch.object(fc, 'overpass', side_effect=fake), \
             mock.patch.object(sys, 'argv', ['fetch_campus.py', '--name', 't', '--bbox', '0,0,0.001,0.001', '--flat',
                                             '--overpass', 'https://mirror.example/api/interpreter']):
            fc.main()
            self.assertEqual(seen['url'], 'https://mirror.example/api/interpreter')
            self.assertEqual(sorted(os.listdir(tmp)), ['t.json'])


if __name__ == '__main__':
    unittest.main()
