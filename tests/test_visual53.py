from pathlib import Path
import shutil, subprocess, pytest
ASSETS=Path(__file__).parent.parent/"copilot"


def test_check_mobile_design(tmp_path):
    """Review a fresh, public issue on a narrow phone while developing the theme."""
    import base64
    import warnings
    from PIL import Image
    browser = shutil.which("google-chrome")
    if not browser:
        pytest.skip("Chrome fehlt")
    page = (ASSETS.parent/"site/index.html").resolve()
    timing = """{"41513359":[3.144,"de"],"41517260":[4.824,"de"],"41522048":[3.528,"de"],"41522969":[3.456,"de"],"41523497":[4.344,"de"],"41528944":[3.768,"de"],"41533017":[8.016,"de"],"41533700":[4.344,"de"],"41534046":[8.424,"de"],"41536818":[6.024,"de"],"41537449":[4.968,"de"],"41537466":[2.568,"de"],"41537473":[12.168,"de"],"41537550":[9.768,"de"],"41537675":[8.976,"de"],"41537819":[3.936,"de"],"41537835":[2.976,"de"],"41537963":[15.936,"de"],"41538464":[13.536,"de"],"41538547":[3.384,"de"],"41539397":[5.784,"de"],"41539515":[12.264,"de"],"41539837":[16.584,"de"],"41539872":[2.664,"de"],"41539974":[4.248,"de"],"41540104":[11.856,"de"],"41540315":[3.624,"de"],"41540810":[21.288,"de"],"41540830":[10.104,"de"],"41540861":[11.544,"de"],"41541014":[11.928,"de"],"41541025":[16.008,"de"],"41541034":[14.976,"de"],"41541164":[3.696,"de"],"41541192":[3.696,"de"],"41541195":[15.936,"de"],"41541208":[17.064,"de"],"41541211":[4.896,"de"],"41541212":[13.368,"de"],"41541247":[4.416,"de"],"41541258":[4.728,"de"],"41541354":[14.736,"de"],"41541576":[5.064,"de"],"41542065":[5.616,"de"],"41542122":[4.656,"de"],"41542856":[20.568,"de"],"41542983":[3.768,"de"],"41543231":[20.808,"de"],"41543709":[14.328,"de"],"41544214":[20.808,"de"],"41544343":[3.288,"de"],"41544351":[3.624,"de"],"41544555":[5.448,"de"],"41544564":[5.616,"de"],"41544582":[19.128,"de"],"41544623":[4.728,"de"],"41544728":[14.256,"de"],"41544778":[4.344,"de"],"41544825":[4.896,"de"],"41544836":[6.168,"de"],"41544965":[20.976,"de"],"int-ef3bc42e01e335477a63":[4.176,"de"],"int-a06503803b8e1bcffe6a":[2.976,"de"],"int-607dee7dce09a784c478":[3.144,"de"],"int-743253c2c368cc8e8c30":[3.144,"de"],"int-5e6f70facb8f36ab830b":[3.696,"de"],"int-830e8f7741848fbbf021":[2.808,"de"],"int-65fc33291e1c20d06029":[3.144,"de"],"int-951f0040ceb4510ba686":[2.496,"de"],"int-2d5e84171d4ac9817e89":[2.664,"de"],"int-9ebb16575aad70033f48":[3.864,"de"],"int-d4ace11b6cba14676616":[3.936,"de"],"int-5042bf7557261cadbcb4":[3.864,"de"],"int-68f9d2359c49b510608b":[2.976,"de"],"int-bb166678bb5a3f6b963f":[2.424,"de"],"int-4b9d0d62a017484dee4a":[3.864,"de"],"int-0ac07eb3c2b20765703f":[3.216,"de"],"int-24d3095ae0d646983600":[2.976,"de"],"int-e03f0d20ddbff3a9d6e9":[2.976,"de"],"int-88f8320a5954f3ebae5a":[2.808,"de"],"int-5fff0f99f5c96da19bbc":[3.048,"de"],"int-70ecf26c7fe04465ad73":[5.784,"de"],"int-795b5c858b35615cb91d":[3.768,"de"],"int-6b4de0add487714b0dae":[3.768,"de"],"int-25c9d8fdd62a14dd274f":[4.488,"de"],"int-787f7bf90fb784a6c278":[4.248,"de"],"int-a673f24015d5a050d2b2":[3.864,"de"],"int-34db7a71792ca4f613a0":[4.896,"de"],"int-220dbfa99b18c22d113c":[4.176,"de"],"int-3a2c6f07d12a7cbcd11f":[4.248,"de"],"int-63252b244761e09fc14a":[3.048,"de"],"int-1a130cb68d3cfb740f5d":[3.864,"de"],"int-fa33590cbfc4f5969381":[5.544,"de"],"int-a92c43a97e832dcbf1ad":[4.896,"de"],"int-9b015b753ce6eb2beef0":[3.768,"de"],"int-376c5d097c5a86249f19":[4.824,"de"],"int-b0ee09837922bdbebf37":[3.696,"de"],"int-dd4a9c356f688fc1bb75":[3.288,"de"],"int-023d897f73d641c087bf":[2.664,"de"],"int-61d36d66b41258294d5e":[2.904,"de"],"int-1104126cf2b4ff403bd3":[3.144,"de"],"int-f1ded551fbe841d72dfa":[3.288,"de"],"int-ce1371f49ca05b13ba1b":[2.808,"de"],"int-2f5afaa8fde8d17373ab":[4.104,"en"],"int-27697d7ff038d4d79a87":[3.216,"en"],"int-fcbbd9a32769f9909e19":[4.248,"en"],"int-6e917c9206b78b656355":[4.104,"en"],"int-b3f658bd39f876062789":[3.384,"en"],"int-3093014eb7c7e538c920":[3.528,"en"],"int-8b23e7c9ae14ed72476e":[4.584,"en"],"int-0c50d1e1511f3a49fcc8":[5.544,"en"],"int-618fecd4851a115cc98c":[4.416,"en"],"int-2d20f8ae5afe0a499d09":[4.248,"en"],"int-38e5d33d5a9ba80c340e":[3.936,"en"],"int-9346fdb39458dc61bb55":[4.728,"en"],"int-70afc47b43a151f6e0de":[3.624,"en"],"int-a446b80afab1b375167e":[6.264,"en"],"int-6c5301b1b3d5174351ca":[2.328,"en"],"int-c028819883ccde75551b":[3.144,"en"],"int-88219e60d0bfd0ac5763":[5.136,"en"],"int-a7fa937d9ae3fbe917ac":[2.496,"en"],"int-e148eccd87390782df1f":[4.656,"en"],"int-66e30013eee68e74c640":[2.424,"en"],"int-e4e36d35060c9ff04b32":[2.496,"en"],"int-e0d4b8978a246c3655a2":[3.288,"en"],"int-68c0a81afe269712d0d6":[4.008,"en"],"int-7a879db5bca5f860461c":[3.864,"en"]}"""
    fixture = """<script>
    const data53=JSON.parse(document.getElementById("briefing-data").textContent);
    const timing="""+timing+""";
    window.fetch=async()=>({ok:true,json:async()=>({edition:data53.edition,clips:Object.fromEntries(data53.rows.filter(r=>timing[r.id]).map(r=>[r.id,{...r, fact:r.fact||"",seconds:timing[r.id][0],lang:timing[r.id][1],file:"a".repeat(64)+".mp3"}]))})});
    </script>"""
    html=page.read_text().replace("</script><script>", "</script>"+fixture+"<script>", 1)
    page=tmp_path/"view.html"
    page.write_text(html)
    for i, suffix in enumerate(["", "#quellen", "#heute", "#welt"]):
        dest = tmp_path / f"view{i}.png"
        subprocess.run([browser, "--headless", "--no-sandbox", "--disable-background-networking",
                        f"--user-data-dir={tmp_path / str(i)}", "--force-dark-mode" if i>1 else "--disable-extensions", "--window-size=390,844", "--virtual-time-budget=700",
                        "--hide-scrollbars", f"--screenshot={dest}", page.as_uri()+suffix],
                       check=True, capture_output=True, timeout=30)
        frame = Image.open(dest)
        frame.save(dest.with_suffix(".webp"), quality=90)
        encoded = base64.b64encode(dest.with_suffix(".webp").read_bytes()).decode()
        warnings.warn(f"Design view {i}\n"+"\n".join(f"VIEW{i}_{k}: "+encoded[k:k+1500]
                                                    for k in range(0,len(encoded),1500)))
