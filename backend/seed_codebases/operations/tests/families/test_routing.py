"""Breaking-Change Bounty: delivery planning must keep working whatever geokit version is vendored."""
from warehouse.routing.planner import closest_warehouse, delivery_eta, route_length

MUMBAI = [("Andheri", 19.1136, 72.8697), ("Thane", 19.2183, 72.9781), ("Colaba", 18.9067, 72.8147)]


def test_route_length():
    assert route_length([(19.0760, 72.8777), (19.1136, 72.8697), (19.2183, 72.9781)]) == 20.549
    assert route_length([(19.0760, 72.8777)]) == 0


def test_delivery_eta_is_whole_minutes():
    eta = delivery_eta((19.1136, 72.8697), (19.0760, 72.8777))
    assert eta == 11 and isinstance(eta, int)


def test_closest_warehouse():
    assert closest_warehouse(MUMBAI, 19.0, 72.83) == "Colaba"
    assert closest_warehouse(MUMBAI, 19.2, 72.95) == "Thane"
