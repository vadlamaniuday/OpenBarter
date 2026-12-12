import io

from PIL import Image


def image_bytes(color: str = "green") -> bytes:
    image = Image.new("RGB", (800, 600), color)
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG")
    return buffer.getvalue()


async def test_create_list_and_view_product(client, user_factory, category_factory):
    user = await user_factory("seller")
    category = await category_factory("Electronics")
    response = await client.post(
        "/api/v1/products",
        headers=user["headers"],
        json={
            "title": "AAA batteries pack",
            "description": "Unopened pack of ten AAA batteries, bought by mistake.",
            "category_id": str(category.id),
            "condition": "new",
            "reference_value": 80,
            "city": "Bengaluru",
            "locality": "Indiranagar",
            "looking_for": "AA batteries",
        },
    )
    assert response.status_code == 201, response.text
    product = response.json()
    assert product["status"] == "available"
    assert float(product["reference_value"]) == 80.0

    listing = await client.get("/api/v1/products")
    assert listing.status_code == 200
    assert listing.json()["total"] == 1
    assert listing.json()["items"][0]["owner"]["full_name"] == "Seller Test"

    detail = await client.get(f"/api/v1/products/{product['id']}")
    assert detail.status_code == 200
    assert detail.json()["product"]["looking_for"] == "AA batteries"
    assert detail.json()["product"]["views_count"] == 1

    searched = await client.get("/api/v1/products", params={"q": "batteries"})
    assert searched.json()["total"] == 1
    excluded = await client.get("/api/v1/products", params={"q": "laptop"})
    assert excluded.json()["total"] == 0

    filtered = await client.get("/api/v1/products", params={"city": "Mumbai"})
    assert filtered.json()["total"] == 0
    filtered = await client.get(
        "/api/v1/products", params={"min_value": 100, "max_value": 200}
    )
    assert filtered.json()["total"] == 0


async def test_owner_can_edit_and_archive(client, user_factory, product_factory):
    owner = await user_factory("owner")
    product = await product_factory(owner, title="Old desk")
    patch = await client.patch(
        f"/api/v1/products/{product['id']}",
        headers=owner["headers"],
        json={"title": "Solid wood desk", "reference_value": 900},
    )
    assert patch.status_code == 200
    assert patch.json()["title"] == "Solid wood desk"

    archive = await client.delete(
        f"/api/v1/products/{product['id']}", headers=owner["headers"]
    )
    assert archive.status_code == 200

    public = await client.get(f"/api/v1/products/{product['id']}")
    assert public.status_code == 404
    owner_view = await client.get(
        f"/api/v1/products/{product['id']}", headers=owner["headers"]
    )
    assert owner_view.status_code == 200
    assert owner_view.json()["product"]["status"] == "archived"

    public_list = await client.get("/api/v1/products")
    assert public_list.json()["total"] == 0

    mine = await client.get(
        "/api/v1/products", headers=owner["headers"], params={"mine": "true"}
    )
    assert mine.json()["total"] == 1


async def test_cannot_edit_or_archive_someone_elses_listing(
    client, user_factory, product_factory
):
    owner = await user_factory("owner2")
    stranger = await user_factory("stranger")
    product = await product_factory(owner, title="Private item")

    patch = await client.patch(
        f"/api/v1/products/{product['id']}",
        headers=stranger["headers"],
        json={"title": "Hijacked"},
    )
    assert patch.status_code == 403
    delete = await client.delete(
        f"/api/v1/products/{product['id']}", headers=stranger["headers"]
    )
    assert delete.status_code == 403


async def test_image_upload_and_limits(client, user_factory, product_factory):
    owner = await user_factory("photographer")
    product = await product_factory(owner, title="Camera bag")

    for index in range(5):
        upload = await client.post(
            f"/api/v1/products/{product['id']}/images",
            headers=owner["headers"],
            files={"file": (f"photo{index}.jpg", image_bytes(), "image/jpeg")},
        )
        assert upload.status_code == 201, upload.text
    assert upload.json()["image_count"] == 5

    sixth = await client.post(
        f"/api/v1/products/{product['id']}/images",
        headers=owner["headers"],
        files={"file": ("sixth.jpg", image_bytes(), "image/jpeg")},
    )
    assert sixth.status_code == 400

    detail = await client.get(f"/api/v1/products/{product['id']}")
    assert len(detail.json()["product"]["images"]) == 5

    image_id = detail.json()["product"]["images"][0]["id"]
    removed = await client.delete(
        f"/api/v1/products/{product['id']}/images/{image_id}",
        headers=owner["headers"],
    )
    assert removed.status_code == 200
    detail = await client.get(f"/api/v1/products/{product['id']}")
    assert len(detail.json()["product"]["images"]) == 4

    invalid = await client.post(
        f"/api/v1/products/{product['id']}/images",
        headers=owner["headers"],
        files={"file": ("notes.txt", b"not an image", "text/plain")},
    )
    assert invalid.status_code == 400


async def test_prohibited_content_and_validation(
    client, user_factory, category_factory
):
    user = await user_factory("rules")
    category = await category_factory()
    prohibited = await client.post(
        "/api/v1/products",
        headers=user["headers"],
        json={
            "title": "Stolen bicycle",
            "description": "A bicycle that is definitely not stolen, promise.",
            "category_id": str(category.id),
            "condition": "good",
            "city": "Bengaluru",
            "locality": "Indiranagar",
            "looking_for": "Anything",
        },
    )
    assert prohibited.status_code == 400

    negative = await client.post(
        "/api/v1/products",
        headers=user["headers"],
        json={
            "title": "Valid title",
            "description": "A sufficiently long description for validation.",
            "category_id": str(category.id),
            "condition": "good",
            "reference_value": -10,
            "city": "Bengaluru",
            "locality": "Indiranagar",
            "looking_for": "Anything",
        },
    )
    assert negative.status_code == 422


async def test_owner_cannot_request_own_listing(
    client, user_factory, product_factory
):
    owner = await user_factory("selfexchange")
    product = await product_factory(owner, title="My only item")
    other = await product_factory(owner, title="My second item")
    response = await client.post(
        "/api/v1/exchange-requests",
        headers=owner["headers"],
        json={
            "requested_product_id": product["id"],
            "offered_product_id": other["id"],
        },
    )
    assert response.status_code == 400
