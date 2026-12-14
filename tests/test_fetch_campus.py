"""Tests for tools/fetch_campus.py: river lines become water areas, and a failed fetch writes nothing.

  python3 -m unittest tests/test_fetch_campus.py -v
"""
import importlib.util, json, os, sys, tempfile, unittest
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
                                             '--overpass', 'https://mirror.example/api/interpreter', '--allow-empty']):
            fc.main()
            self.assertEqual(seen['url'], 'https://mirror.example/api/interpreter')
            self.assertEqual(sorted(os.listdir(tmp)), ['t.json'])


class OverpassErrors(unittest.TestCase):
    def test_runtime_error_remark_raises(self):
        bad = {'remark': 'runtime error: Query timed out in "query" at line 3 after 91 seconds.', 'elements': [{'type': 'way', 'id': 1, 'nodes': [1, 2]}]}
        with mock.patch.object(fc, 'http', return_value=bad):
            with self.assertRaises(RuntimeError):
                fc.overpass(0, 0, 0.001, 0.001)

    def test_harmless_remark_passes(self):
        ok = {'remark': 'note: area data is from yesterday', 'elements': []}
        with mock.patch.object(fc, 'http', return_value=ok):
            self.assertEqual(fc.overpass(0, 0, 0.001, 0.001), ok)

    def test_zero_buildings_never_replaces_a_campus(self):
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(fc, 'OUT', tmp), \
             mock.patch.object(fc, 'overpass', return_value={'elements': []}), \
             mock.patch.object(sys, 'argv', ['fetch_campus.py', '--name', 't', '--bbox', '0,0,0.001,0.001', '--flat']):
            open(os.path.join(tmp, 't.json'), 'w').write('{"good": true}')
            with self.assertRaises(SystemExit):
                fc.main()
            self.assertEqual(open(os.path.join(tmp, 't.json')).read(), '{"good": true}')


def fake_usgs(drop=None, shuffle=True):
    """Stands in for fc.http on the USGS getSamples endpoint: height = 100 + index, returned out of order."""
    calls = []
    def http(url, data=None, **kw):
        import json as J, urllib.parse as UP
        pts = J.loads(UP.parse_qs(data.decode())['geometry'][0])['points']
        calls.append(len(pts))
        base = sum(calls[:-1])
        out = [{'locationId': i, 'value': str(100 + base + i)} for i in range(len(pts)) if base + i != drop]
        return {'samples': out[::-1] if shuffle else out}
    return http, calls


class UsgsGrid(unittest.TestCase):
    def test_values_come_back_in_grid_order_across_chunks(self):
        http, calls = fake_usgs()
        with mock.patch.object(fc, 'http', side_effect=http), mock.patch.object(fc.time, 'sleep'):
            h = fc.usgs_grid(fc.Proj(29.88, -97.94), 0, 0, 10, 10, 30, 30)
        self.assertEqual(h, [100 + i for i in range(900)])
        self.assertTrue(all(n <= fc.USGS_CHUNK for n in calls))
        self.assertEqual(len(calls), -(-900 // fc.USGS_CHUNK))

    def test_missing_sample_falls_back_to_none(self):
        http, _ = fake_usgs(drop=5)
        with mock.patch.object(fc, 'http', side_effect=http), mock.patch.object(fc.time, 'sleep'):
            self.assertIsNone(fc.usgs_grid(fc.Proj(29.88, -97.94), 0, 0, 10, 10, 5, 5))

    def test_service_error_falls_back_to_none(self):
        with mock.patch.object(fc, 'http', side_effect=RuntimeError('down')), mock.patch.object(fc.time, 'sleep'):
            self.assertIsNone(fc.usgs_grid(fc.Proj(29.88, -97.94), 0, 0, 10, 10, 5, 5))


class Smoothing(unittest.TestCase):
    """A narrow crest (Old Main's hill) survives bare-earth data; the roof filter is for the coarse surface model."""
    @staticmethod
    def spike(proj, x0, z0, dx, dz, nx, nz):
        return [10.0 if (i, j) == (nx // 2, nz // 2) else 0.0 for j in range(nz) for i in range(nx)]

    def test_surface_model_is_filtered(self):
        t = fc.make_terrain(fc.Proj(0, 0), 100, 100, 9, self.spike)
        self.assertLess(max(t['h']) - min(t['h']), 1)

    def test_bare_earth_is_not_filtered(self):
        t = fc.make_terrain(fc.Proj(0, 0), 100, 100, 9, self.spike, smooth=False)
        self.assertAlmostEqual(max(t['h']) - min(t['h']), 10, delta=0.01)

    def test_cli_dem_usgs_uses_usgs_without_smoothing(self):
        seen = {}
        def fake_bake(osm, proj, bbox, name, grid, heights_fn, smooth=True):
            seen.update(fn=heights_fn, smooth=smooth, grid=grid)
            return {'buildings': [], 'paths': [], 'areas': [], 'trees': []}
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(fc, 'OUT', tmp), \
             mock.patch.object(fc, 'overpass', return_value={'elements': []}), mock.patch.object(fc, 'bake', side_effect=fake_bake), \
             mock.patch.object(sys, 'argv', ['fetch_campus.py', '--name', 't', '--bbox', '0,0,0.001,0.001', '--dem', 'usgs', '--allow-empty']):
            fc.main()
            credits = json.load(open(os.path.join(tmp, 't.json')))['credits']
        self.assertIs(seen['fn'], fc.usgs_grid)
        self.assertFalse(seen['smooth'])
        self.assertTrue(any('USGS' in c for c in credits) and not any('Open-Meteo' in c for c in credits))


if __name__ == '__main__':
    unittest.main()
