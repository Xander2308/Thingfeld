import json
M = {
'hainhueterin': ("a sturdy young grove warden woman with a leaf-crowned helmet and a big wooden shield sprouting little flowers, standing guard with puffed cheeks while a hedgehog hides behind her boots", "a sunlit sacred grove with ancient oaks"),
'seidkona': ("a seid sorceress with a carved staff and a sling bag of herbs, slinging a glowing healing charm, a sleepy owl on her head", "a misty coastal meadow with standing stones"),
'fjordrobbe': ("a chubby grey seal wearing a tiny viking helmet, balancing a round shield on its nose and clapping its flippers proudly", "a turquoise fjord with rocks and seagulls"),
'freyjas_katze': ("one of Freyja's big fluffy grey cats, mid-pounce with a smug face, a ball of golden yarn tangled around its paws", "a flowering summer meadow"),
'vanenkrieger': ("a calm Vanir spearman with a braided beard decorated with wheat ears, leaning on a spear, a little bird nesting in his helmet", "golden wheat fields on a fertile hill"),
'gullinborsti': ("Freyr's golden boar Gullinborsti charging at full speed with glowing golden bristles, piglets running behind trying to keep up", "a glowing forest path at dusk"),
'njoerd': ("the sea god Njord, a jolly bearded sailor god with a fish net over his shoulder, standing on a wave and summoning water with one hand, a crab pinching his toe", "a bright stormy coast with waves and a longship"),
'freyja': ("the goddess Freyja in a feathered falcon cloak, confident and laughing, golden amber necklace Brisingamen glowing, spring flowers bursting around her", "a radiant spring garden with blossoming trees"),
'freyr': ("the fertility god Freyr, tall and warm-hearted, holding a sunlit magic sword that fights by itself floating beside him, sun rays and sprouting plants all around", "sunny rolling green hills with golden fields"),
'wachstum': ("a tiny viking watering a sprout that explodes into a huge leafy beanstalk, lifting him up comically into the air", "a lush green valley under a blue sky"),
'seidr_fluch': ("a swirling green-turquoise seid curse spiral freezing a surprised enemy warrior into a cocoon of vines and frost, only his nose and helmet horns sticking out", "a mystical twilight marsh"),
'lebensbaum': ("a glowing tree of life with golden apples, wounded vikings resting under it and getting healed by falling glowing leaves, one asleep and snoring", "a peaceful hilltop at sunrise"),
'schildzwerg': ("a short stout dwarf hiding completely behind a huge iron tower shield, only his braided beard and boots visible below, arrows bouncing off", "a dark stone mountain hall with torches"),
'armbrustzwerg': ("a grumpy dwarf crossbowman with goggles aiming a heavy crossbow, his long beard tucked into his belt, a pile of bolts", "a rocky mountain gate"),
'axtzwerg': ("an angry red-bearded dwarf swinging a double-bladed axe almost as big as himself, spinning, his helmet slipping over his eyes", "a cavern with glowing crystals"),
'bergwacht': ("a massive armored dwarf guardian standing like a wall in a mountain pass, arms crossed, a goat napping on his helmet", "a narrow mountain pass with stone gates carved into the cliffs"),
'runenschmied': ("a dwarf rune smith carving glowing runes into a warrior's shield with a tiny chisel, the warrior looking nervous, sparks of light", "a forge workshop full of tools and hanging runes"),
'ballista': ("a big wooden ballista operated by two dwarves arguing about the aim, one cranking the winch, the bolt pointing slightly crooked", "a fortified mountain wall at sunset"),
'brokk': ("the dwarf brothers Brokk and Sindri forging at a great anvil, one pumping the bellows while a fly bites his eyelid, the other hammering a glowing hammer, sparks everywhere", "a huge underground forge with lava light"),
'durin': ("Durin, the legendary dwarf king with a long silver-gold braided beard and a rune-covered crown, holding a giant warhammer and a glowing shield, calm and proud", "a vast golden throne hall carved into a mountain"),
'schmiedefeuer': ("a roaring forge fire with a dwarf holding a sword into the flames, the blade glowing white hot, his beard sparking at the tip", "a dark forge with an anvil"),
'runenschild': ("a round shield covered in glowing rune circles projecting a dome of light, a dwarf behind it calmly sipping ale while rocks bounce off", "a stone battlefield in the mountains"),
'steinschlag': ("a rockslide tumbling down a mountain on a surprised troll, a smug dwarf at the top dusting off his hands", "a steep mountain slope"),
}
FAC = {
 'vanen': "Faction look: Vanir - lush and alive, spring green and sea-turquoise dominate, soft golden sunlight, flowers and water, gentle and warm.",
 'zwerge': "Faction look: Dwarves - deep underground halls of dark stone, warm copper and amber forge light, glowing runes, soot and sparks.",
}
ids = list(M)
R = []
for i, cid in enumerate(ids):
    mot, bg = M[cid]
    fac = 'vanen' if i < 12 else 'zwerge'
    p = ("Use the reference image only for its art style, linework, halftone texture and humor, not its character, palette or background. "
         f"Card illustration for a Norse mythology card game: {mot}. Background: {bg}; no red moon. {FAC[fac]} "
         "Light comic book style: confident black ink linework, flat colors with simple cel shading and halftone texture, bold graphic shapes, exaggerated cartoon proportions, limited palette. "
         "Ornaments in Norse Urnes animal interlace and runes, not Celtic knots. Funny, characterful, not gory. Subject centered, fills upper two thirds, darker edges for a card frame. No text, no speech bubbles, no border, no logo.")
    R.append({"index": i, "params": {"model": "gpt_image_2_6", "quality": "high", "resolution": "1k", "aspect_ratio": "3:4", "medias": [{"value": "5c8ba2e7-fce8-493a-bad8-5d61fd28326e", "role": "image_references"}], "prompt": p}})
[json.dump({'requests': R[a:z]}, open(f'q{b}.json', 'w')) for b, (a, z) in enumerate([(0, 8), (8, 16), (16, 23)])]
json.dump(ids, open('newids.json', 'w'))
print(len(R))
