# id: (Motiv mit Witz, Hintergrund, Akzent)
M = {
'bogenschuetze': ("a lanky Viking archer squinting with one eye closed, tongue poking out in concentration, an arrow already split through a hanging apple, a startled squirrel nearby", "a misty birch forest at dawn", ""),
'einherjar': ("a battle-scarred undying einherjar warrior with bandages and a mead horn, grinning with a missing tooth, feasting with one hand and holding a sword with the other", "inside the golden feast hall of Valhalla with long tables, shields on the walls, warm firelight", ""),
'skalde': ("a plump enthusiastic skald singing with eyes closed and mouth wide open, strumming a lyre, a fellow warrior behind him covering his ears", "a cozy longhouse interior with a hearth fire and smoke", ""),
'walkuere': ("a confident valkyrie with winged helmet swooping down on a winged horse, smirking, carrying a fallen warrior over her shoulder who gives a happy thumbs up", "stormy clouds above a battlefield with sun rays breaking through", ""),
'odinsrabe': ("one of Odin's ravens, a clever black raven with one shiny gold earring, stealing a gold coin, looking sideways slyly", "a high rocky cliff with wind and clouds, wide sky", ""),
'speerwurf': ("a spear flying straight at the viewer with motion lines, a tiny surprised enemy in the distance ducking, the thrower in the background in follow-through pose", "an open snowy valley battlefield", ""),
'iduns_apfel': ("the goddess Idun's golden apple of youth glowing on a branch, an old wrinkled viking taking a bite and his beard turning young and bright, sparkles", "a lush magical orchard with blossoms", "soft golden light"),
'thor': ("the thunder god Thor, huge, red-bearded and cheerful, swinging his short-handled hammer Mjolnir with lightning crackling, his helmet's wings windblown, two goats peeking from behind", "storm clouds with lightning bolts over mountains", "electric blue lightning"),
'frostling': ("a small mischievous frost imp made of ice and snow, giggling while blowing freezing breath at a viewer's direction, icicle hair", "a frozen ice cave with blue crystals", "icy blue"),
'steinwerfer': ("a lumpy hill giant winding up to throw a huge boulder, tongue out in effort, a pile of rocks beside him, one rock bonking his own foot", "a rocky mountain pass with scree slopes", "icy blue"),
'reifriese': ("a towering frost giant with a beard of icicles and frost-covered armor, stomping, tiny vikings fleeing between his feet, he looks almost bored", "a glacier with blue ice walls and blowing snow", "icy blue"),
'moorhexe': ("a sly bog witch knee-deep in swamp water, stirring a bubbling cauldron, a frog on her hat, holding up a crooked finger cursing, will-o-wisps around", "a foggy moor with dead trees and reeds", "ghostly green"),
'eisatem': ("a frost giant's huge face blowing a freezing gust that turns a fleeing viking into a funny ice statue mid-step", "a windy frozen plain", "icy blue"),
'fenrir': ("the monstrous wolf Fenrir, enormous and shaggy, straining against a broken magical chain, jaws open in a wild grin, glowing eyes", "a dark rocky island under a stormy night sky", "icy blue and ember orange"),
'joermungandr': ("the world serpent Jormungandr rising from the sea in giant coils, a tiny longboat crew in front of it staring up in panic, the serpent looking curious", "a stormy ocean with huge waves", "sea green"),
'flut': ("a giant wave flooding a valley, vikings floating by in barrels and on shields, one still holding his mug of mead, a goat on a roof", "a flooded fjord valley in the rain", "sea blue"),
'brueckensturz': ("a wooden bridge collapsing over a gorge, a viking running and leaping just in time, another dangling from a plank, planks flying", "a deep river gorge with waterfalls", ""),
'kriegsbanner': ("a large war banner with a raven sigil flapping proudly on a pole planted in the snow, a small drummer boy cheering beside it", "a hilltop at sunset with an army's spears in the background", ""),
'schildstandarte': ("a standard of round shields stacked into a tall totem with a carved dragon head on top, a dog sleeping safely behind it", "a fortified wooden palisade camp", ""),
'rudelhorn': ("a big carved horn being blown by a hunter, a pack of wolves howling along with him in harmony", "a moonlit snowy forest edge", "icy blue"),
'odinsauge': ("the all-seeing single eye of Odin as a glowing orb set into a carved standing stone, two ravens perched on top looking in different directions", "a misty mountain top above the clouds", "golden glow"),
'walhallsruf': ("a golden horn hanging at the doors of Valhalla, light pouring out, warriors' ghostly silhouettes happily marching up a rainbow path towards it", "the rainbow bridge Bifrost in the sky", "golden light"),
'frostaltar': ("an ancient altar of blue ice with runes, a frost giant priest pouring freezing mist over it, a frozen fish as an offering", "a frozen temple hall with ice pillars", "icy blue"),
'yggdrasil': ("the colossal roots of the world tree Yggdrasil glowing with life, a squirrel, a stag nibbling leaves, and a small dragon gnawing a root", "a magical cosmic forest with stars between the roots", "soft green glow"),
'belagerungsturm': ("a rickety wooden siege tower on wheels being pushed by grumpy vikings, one at the top waving a flag, the whole thing leaning dangerously", "in front of an enemy longhouse palisade", ""),
'runenmeister': ("a wise bald rune master with a huge white beard carving glowing runes into a standing stone, rune symbols floating around him, one rune landing on his nose", "a stone circle at twilight", "golden glow"),
'hirdmann': ("a loyal hirdman bodyguard with spear and round shield, proudly flexing and slapping a comrade on the back, both laughing", "a longhouse courtyard with torches", ""),
'ulfhednar': ("an ulfhednar wolf-warrior wearing a wolf pelt with the wolf head as a hood, charging on all fours with a howl, the wolf hood's eyes seem to wink", "a pine forest at dusk", ""),
'schlachtruf': ("a group of vikings shouting a battle cry together with mouths wide open, their breath forming one big cloud, one tiny viking in the back shouting loudest", "a snowy battlefield at morning", ""),
'jarl': ("a proud jarl with a fur-trimmed cloak and golden arm rings sitting on a carved wooden throne, pointing forward commandingly while a dog sleeps at his feet", "a grand chieftain's hall with carved pillars", ""),
'gungnir': ("Odin's spear Gungnir flying through the air trailing golden runes and light, glowing tip", "a dramatic sky above a mountain fortress", "golden light"),
'heimdall': ("the watchman god Heimdall with golden teeth grinning, holding the giant horn Gjallarhorn, standing at the end of the rainbow bridge, listening intently with a hand cupped to his ear", "the rainbow bridge Bifrost and starry sky", "rainbow light"),
'tyr': ("the one-handed god of war Tyr, stern but with a wry smile, holding a sword in his only hand and a wolf-bitten wrist cuff, a little wolf pup tugging his cloak", "a stone fortress gate", ""),
'freya': ("the goddess Freya, beautiful and confident, in a feathered cloak, riding a chariot pulled by two fluffy grumpy cats, golden tears of amber, spring flowers blooming where she passes", "a golden meadow with sunbeams", "soft golden and rose light"),
'angrboda': ("the giantess Angrboda, wild-haired witch of the iron wood, holding a squirming wolf pup like a proud mother, smirking", "a dark iron-grey forest", "icy blue"),
'wolfswelpe': ("a small clumsy fluffy wolf pup tripping over its own paws while trying to look fierce, tiny howl", "a snowy forest clearing", "icy blue"),
'frostnacht': ("a freezing night where everything is covered in frost, two vikings frozen solid mid-argument, icicles on their noses", "a frozen village at night under stars", "icy blue"),
'garm': ("the hellhound Garm, huge, chained at a cave entrance, blood-red chest fur, growling but with a dog's goofy tongue", "the gloomy entrance cave to Helheim with mist", "ghostly green"),
'hrungnir': ("the stone giant Hrungnir with a head and heart of stone, carrying a giant whetstone shield, standing like an immovable wall, a bird sitting on his shoulder", "a stone mountain plateau", "icy blue"),
'skoell_hati': ("the twin wolves Skoll and Hati chasing a sun and a moon across the sky, one with flaming fur, one with silvery fur, both grinning", "a split sky half day half night", "ember orange and silver blue"),
'skadi': ("the giantess Skadi, goddess of winter hunting, on skis with a bow, drawing an icy arrow, braids flying, confident grin", "snowy mountain slopes with pine trees", "icy blue"),
'hel': ("the queen of the dead Hel, half her face beautiful and pale and half skeletal, sitting on a bone throne, looking bored and examining her nails", "the misty hall of Helheim with ghostly figures", "ghostly green"),
'surtr': ("the fire giant Surtr, huge and made of glowing magma, swinging a flaming sword, little vikings running away with their beards on fire", "a burning volcanic landscape of Muspelheim", "fiery orange and red"),
'pluenderer': ("a sneaky viking plunderer running away with an armful of loot, a goat under one arm and a stolen chicken on his helmet", "a burning village at night", ""),
'ratatoskr': ("the gossiping squirrel Ratatoskr running down the trunk of the world tree, cheeks stuffed, chattering, holding a tiny scroll of insults", "the huge bark of the world tree with branches", "soft green"),
'voelva': ("a young wandering seeress with a staff and a tankard, eyes rolled back in a trance while a cat on her shoulder looks unimpressed", "a smoky tent with charms and dried herbs", ""),
'zwergenschmied': ("a stout dwarf blacksmith hammering a glowing sword on an anvil, sparks flying, his beard tucked into his belt, one spark singeing his eyebrow", "a cave forge with lava light", "fiery orange"),
'nornen': ("the three Norns weaving the threads of fate at the roots of the world tree, one young, one middle-aged, one ancient, the ancient one tangled in thread", "a mystical well under giant roots", "golden glow"),
'sleipnir': ("Odin's eight-legged horse Sleipnir galloping at full speed, its legs a blur, mane flying, looking very pleased", "clouds and sky high above the world", ""),
'bergnebel': ("a thick fog rolling over mountain peaks, two vikings on opposite peaks squinting blindly, one waving at a rock thinking it is his friend", "misty mountain peaks", "pale grey-blue"),
'freyas_segen': ("a shower of golden flower petals and light falling on wounded vikings who are cheerfully healed, bandages flying off, a falcon cloak feather floating", "a sunny meadow", "golden light"),
'fimbulwinter': ("the endless winter Fimbulwinter, a howling blizzard burying a village, vikings huddled together in a big pile under one blanket, only noses visible", "a village in a raging blizzard", "icy blue"),
'odins_blick': ("Odin with an eye patch and a wide-brimmed hat peeking around a corner with his one eye, holding two cards, a raven whispering in his ear", "a dark library-like hall of rune stones", "golden glow"),
'ragnaroeks_vorbote': ("the herald of Ragnarok, a giant red rooster crowing from a burning tree as the sky cracks, small vikings and giants alike looking up alarmed", "a cracked apocalyptic sky with fire and ice", "fiery orange"),
'loki': ("the trickster god Loki with a sly grin and horned helmet, juggling glowing green flames and swapping two surprised warriors' helmets with magic", "a shadowy hall with green magical sparks", "ghostly green"),
}

FACS={'bogenschuetze': 'asen', 'einherjar': 'asen', 'skalde': 'asen', 'walkuere': 'asen', 'odinsrabe': 'asen', 'speerwurf': 'asen', 'iduns_apfel': 'asen', 'thor': 'asen', 'frostling': 'joetunn', 'steinwerfer': 'joetunn', 'reifriese': 'joetunn', 'moorhexe': 'joetunn', 'eisatem': 'joetunn', 'fenrir': 'joetunn', 'joermungandr': 'joetunn', 'flut': 'neutral', 'brueckensturz': 'neutral', 'kriegsbanner': 'neutral', 'schildstandarte': 'neutral', 'rudelhorn': 'neutral', 'odinsauge': 'neutral', 'walhallsruf': 'neutral', 'frostaltar': 'neutral', 'yggdrasil': 'neutral', 'belagerungsturm': 'neutral', 'runenmeister': 'neutral', 'hirdmann': 'asen', 'ulfhednar': 'asen', 'schlachtruf': 'asen', 'jarl': 'asen', 'gungnir': 'asen', 'heimdall': 'asen', 'tyr': 'asen', 'freya': 'asen', 'angrboda': 'joetunn', 'wolfswelpe': 'joetunn', 'frostnacht': 'joetunn', 'garm': 'joetunn', 'hrungnir': 'joetunn', 'skoell_hati': 'joetunn', 'skadi': 'joetunn', 'hel': 'joetunn', 'surtr': 'joetunn', 'pluenderer': 'neutral', 'ratatoskr': 'neutral', 'voelva': 'neutral', 'zwergenschmied': 'neutral', 'nornen': 'neutral', 'sleipnir': 'neutral', 'bergnebel': 'neutral', 'freyas_segen': 'neutral', 'fimbulwinter': 'neutral', 'odins_blick': 'neutral', 'ragnaroeks_vorbote': 'neutral', 'loki': 'neutral'}

import json
FAC={
 'asen':"Faction look: warm side of the gods (Aesir) - background bathed in warm golden and ember-orange light, sunrise or torchlight, gold accents dominate, deep teal only in the shadows.",
 'joetunn':"Faction look: cold side of the giants (Jotnar) - background cold, nocturnal and icy, deep teal and icy blue dominate, frost and fog, warm colors only as tiny accents.",
 'neutral':"Faction look: neutral world of men (Midgard) - background earthy and twilit, muted forest green, slate grey and bone white, balanced warm and cold light.",
}
R=[]
for i,(cid,(mot,bg,acc)) in enumerate(M.items()):
    p=("Use the reference image only for its art style, linework, halftone texture and humor, not its character, palette or background. "
       f"Card illustration for a Norse mythology card game: {mot}. Background: {bg}; no red moon. {FAC[FACS[cid]]} "
       "Light comic book style: confident black ink linework, flat colors with simple cel shading and halftone texture, bold graphic shapes, exaggerated cartoon proportions, limited palette"
       + (f" with {acc} accents" if acc else "") +
       ". Ornaments in Norse Urnes animal interlace and runes, not Celtic knots. Funny, characterful, not gory. Subject centered, fills upper two thirds, darker edges for a card frame. No text, no speech bubbles, no border, no logo.")
    R.append({"index":i,"params":{"model":"gpt_image_2_6","quality":"high","resolution":"1k","aspect_ratio":"3:4","medias":[{"value":"01dc5304-363e-4c7d-aa83-80cd1e639bc3","role":"image_references"}],"prompt":p}})
for b in range(5):
    json.dump({"requests":R[b*12:(b+1)*12]},open(f"b{b}.json","w"))
json.dump(list(M.keys()),open("ids.json","w"))
print(len(R))
