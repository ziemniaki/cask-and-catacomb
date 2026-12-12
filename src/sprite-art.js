// Each character defines one pixel. Dots and omitted trailing rows are transparent.
export function defineSprites(sprite) {
  const legacySprite = (id, palette, rows, height = 16, width = 16) => sprite(id, palette, rows, height, width);

  // Slouched brim, raised lapels, double-breasted coat and split hem.
  sprite('shady', {
    o: '#1b1719', f: '#454044', h: '#676064', k: '#28242a', s: '#bd9575',
    t: '#a08259', l: '#c4a274', d: '#765d43', b: '#4d3e35', g: '#d3ac6f'
  }, [
    '......ooooo.......', '.....ohhfffoo.....', '.....offhfffo.....',
    '....okkkkkkkko....', '..ooffffffkkkkoo..', '.ooooooooooooooo..',
    '......okkkss......', '....olokkssooo....', '....otloksolto....',
    '...otttlokltddo...', '..oltttdltlddddo..', '..ottodtgtdodtdo..',
    '..otdobttgdodtdo..', '..oddotddtdodddo..', '...obbbggbbbbbbo..',
    '...odtttdttdddo...', '...otdttgtdttdo...', '..olddttdtttddo...',
    '..otddtdodttdddo..', '.obbbbdobobbbbbo..', '....okk...okko....',
    '...ookko..okkko...'
  ]);

  const player = {
    o: '#15101c', s: '#f0c49b', e: '#1b1424', h: '#5a3822',
    c: '#3d5875', d: '#253548', b: '#87542b', g: '#e0a94c', l: '#4c3224'
  };
  const partner = {...player, c:"#9e2a3b", d:"#5e1624", h:"#d9c9a3", g:"#ffe066", b:"#4a2c1d"};
  const walk0 = [
    '.....oooooo.....', '....ohhhhhho....', '...ohssssssho...', '...osesssseso...',
    '...osssssssso...', '....oossssoo....', '...ooccccccoo...', '..oocccggcccoo..',
    '..ooccccccccoo..', '...oobbbbbboo...', '...ooddddddoo...', '...oodd..ddoo...',
    '...ooll..lloo...', '...ooo....ooo...'
  ];
  legacySprite('player0', player, walk0);
  legacySprite('player2_0', partner, walk0);
  const walk1 = [
    '................', '.....oooooo.....', '....ohhhhhho....', '...ohssssssho...',
    '...osesssseso...', '...osssssssso...', '....oossssoo....', '...ooccccccoo...',
    '..oocccggcccoo..', '..ooccccccccoo..', '...oobbbbbboo...', '...ooddddddoo...',
    '..oollo..oollo..', '..oooo....oooo..'
  ];
  legacySprite('player1', player, walk1);
  legacySprite('player2_1', partner, walk1);
  // Seated in lotus, with a saffron kesa and a strand of dark prayer beads.
  legacySprite('zen_master', {
    o:'#1c101d',s:'#efb583',d:'#bb7049',l:'#ffe1ac',g:'#ffce55',r:'#dd6226',
    b:'#8a2822',w:'#fff4d5',k:'#431f36'
  }, [
    '......oooo......','.....olllso.....','....olssssdo....','....osssssdo....',
    '...osoossooso...','....osssssdo....','.....owwwwo.....','....ogowworo....',
    '...ogrgookrbo...','..ogrbrgkrrbbo..','..orbssggssrbo..','...oobrrrrboo...',
    '..oggrbbbbrrgo..','.ogrrgggggrrbbo.','..oobbbbbbboo...','....ooooooo.....'
  ]);

  const armor={o:'#120e1c',s:'#fac796',e:'#1b1220',h:'#1d1b32',g:'#ffda7a',
    c:'#417e9f',d:'#203352',r:'#e34e3a',l:'#e4eef0'};
  const helmet=[
    '..g..oooooo..g..','...ggohhhogg....','...ohggggggho...','..ohhhgggghhho..',
    '..oosessssesoo..','...ohssssssho...','..ogohrrrrhogo..','..occogllgocco..',
    '.ogggcoddocgggo.','.occcodggdoccco.','..ooogrrrrgooo..','....occddcco....'
  ];
  const stride=['...ocddooddco...','...oddo..oddo...','...ooo....ooo...','................'];
  const step=['..ocddo..oddco..','..ooo......ooo..','................'];
  for(const [name,pal] of [['samurai',armor],['samurai2_',{...armor,c:'#e34b56',d:'#75192e',r:'#fff0bd'}]]) {
    legacySprite(name+'0',pal,[...helmet,...stride]);
    legacySprite(name+'1',pal,['................',...helmet,...step]);
  }

  const invaderPal = {
    o: '#12050a', s: '#c98e89', e: '#ff243c', h: '#290e14',
    c: '#961c2e', d: '#520d1a', b: '#42141c', g: '#d48a55', l: '#24090f'
  };
  const invader0Rows = [
    '.....oooooo.....', '....ohhhhhho....', '...ohssssssho...', '...osesssseso...',
    '...osssssssso...', '....oossssoo....', '...ooccccccoo...', '..oocccggcccoo..',
    '..ooccccccccoo..', '...oobbbbbboo...', '...ooddddddoo...', '...oodd..ddoo...',
    '...ooll..lloo...', '...ooo....ooo...'
  ];
  const invader1Rows = [
    '................', '.....oooooo.....', '....ohhhhhho....', '...ohssssssho...',
    '...osesssseso...', '...osssssssso...', '....oossssoo....', '...ooccccccoo...',
    '..oocccggcccoo..', '..ooccccccccoo..', '...oobbbbbboo...', '...ooddddddoo...',
    '..oollo..oollo..', '..oooo....oooo..'
  ];
  legacySprite('en_invader', invaderPal, invader0Rows);
  legacySprite('en_invader0', invaderPal, invader0Rows);
  legacySprite('en_invader1', invaderPal, invader1Rows);
  sprite('item_soul', {
    o: '#14060d', d: '#7a1226', r: '#d92644', p: '#ff708a', g: '#ffd86b', w: '#fff6e0'
  }, [
    '......oo......', '.....orro.....', '....orpppo....', '...orppwppo...',
    '..orppwwgppo..', '..orpgwwgpro..', '..orppwwppdo..', '..odrrpprrdo..',
    '...odrrrrdo...', '....oddddo....', '.....orro.....', '....or..ro....',
    '.....o..o.....', '..............'
  ]);

  sprite('prop_portal_vault', {"o": "#140d0a", "s": "#8c6b43", "l": "#c49f66", "d": "#4d361f", "g": "#e0a93a", "y": "#ffe678", "a": "#d96b1f", "w": "#fff9d6"}, ["....oooooooo....", "...olgggggglo...", "..olsaaaaaaslo..", "..osayywwyyaso..", "..osaywwwwyaso..", "..osgywwwwygso..", "..osayyyyyyaso..", "..osaaayyaaaso..", "..osgaaaaaagso..", "..osddddddddso..", "..oolllllllloo..", "...oooooooooo...", "................", "................", "................", "................"]);
  sprite('item_vaultkey', {"o": "#170f0a", "g": "#e8b33c", "l": "#fff2a6", "d": "#8f5d16"}, ["................", "................", ".....oooooo.....", "....olggggdo....", "...olgdoogldo...", "...ogdo..ogdo...", "....ogdoogdo....", ".....ooddoo.....", "......ogdo......", "......ogdoo.....", "......oggdo.....", "......ogdoo.....", "......oggdo.....", "......oddo......", ".......oo.......", "................"]);
  sprite('item_vaultrelic', {"o": "#170f0a", "g": "#f2b830", "l": "#fff4b0", "w": "#ffffff", "a": "#d96b1f", "d": "#7a350e", "c": "#ffe073", "r": "#ff4757"}, ["................", "......oooo......", ".....olggdo.....", "......oddo......", ".....olggdo.....", "....olwllgdo....", "...olwlcggado...", "...olccgggddo...", "...ogggggaddo...", "...oggaaadddo...", "....oddddddo....", ".....oooooo.....", "................", "................", "................", "................"]);
  sprite('prop_vault_chest', {"o": "#170f0a", "g": "#e8b33c", "l": "#fff2a6", "d": "#8a5818", "b": "#5e3922", "r": "#d9263e"}, ["................", "................", "...oooooooooo...", "..ogllllllllgo..", "..ogbbggggbbgo..", "..oggggggggggo..", "..ogddgrrgddgo..", "..ogbbbbbbbbgo..", "..ogbbbbbbbbgo..", "..ogddddddddgo..", "..ooggggggggoo..", "...oooooooooo...", "................", "................", "................", "................"]);
  sprite('ui_vault_portal', {"w": "#f5f2eb"}, ["................", "................", "....wwwwwwww....", "...ww......ww...", "..ww..wwww..ww..", "..ww.ww..ww.ww..", "..ww.ww..ww.ww..", "..ww..wwww..ww..", "..ww...ww...ww..", "..ww..wwww..ww..", "..ww..wwww..ww..", "..wwwwwwwwwwww..", "..wwwwwwwwwwww..", "................", "................", "................"]);
  const entPal={o:'#10140e',b:'#694326',l:'#946239',d:'#3d2414',g:'#3ca84e',f:'#82eb78',m:'#216332',e:'#ffcf40',c:'#54ff9f'};
  const entRows0=['....oofggfoo....','...ofgggggmmo...','..ooogmmgmmboo..','..obllbbbbllbo..','..obdebbbbdebo..','.ooobbdccdbbooo.','ogbobblbblbbobgo','og.obbdbbdbbo.go','ob.obblbblbbo.bo','oboobbdbbdbboobo','.oo.oodbbdoo.oo.','....obdoodbo....','...oobdoodboo...','...ooo....ooo...','................','................'];
  sprite('en_ent',entPal,entRows0);sprite('en_ent0',entPal,entRows0);
  sprite('en_ent1',entPal,['................','....oofggfoo....','...ofgggggmmo...','..ooogmmgmmboo..','..obllbbbbllbo..','..obdebbbbdebo..','.ooobbdccdbbooo.','ogbobblbblbbobgo','og.obbdbbdbbo.go','ob.obblbblbbo.bo','oboobbdbbdbboobo','.oo.oodbbdoo.oo.','...oobdo.obdo...','...ooo....oooo..','................','................']);
  const uniPal={o:'#181421',w:'#f5f7fa',s:'#c3cde0',m:'#91b8e8',h:'#ffffff',g:'#ffd452',y:'#fff5b8',e:'#ff2b45'};
  const uniRows0=['.............yy.','............ogy.','...........oggo.','........ooogwo..','.......ommwwwoo.','......ommwwewwwo','.....omwwwwsssoo','..oo.mwwwwwwwso.','.ommowhwwwwwwso.','.om.owwwwwwwwso.','..o.ossssssssso.','....owso...owso.','....osgo...osgo.','....ooo....ooo..','................','................'];
  sprite('en_unicorn',uniPal,uniRows0);sprite('en_unicorn0',uniPal,uniRows0);
  sprite('en_unicorn1',uniPal,['................','.............yy.','............ogy.','...........oggo.','........ooogwo..','.......ommwwwoo.','......ommwwewwwo','.oo..omwwwwsssoo','omm.omwwwwwwwso.','.o..owhwwwwwwso.','....ossssssssso.','...owso.....owso','...osgo.....osgo','...ooo......ooo.','................','................']);
  sprite('prop_portal_meadow',{o:'#121821',s:'#6d7873',g:'#3ea651',b:'#38a8f0',l:'#9ee8ff',y:'#ffe678',w:'#ffffff'},['....oooooooo....','...osgssssgso...','..osgbbbbbbgso..','..osbllwwllbso..','..osblwywllbso..','..osbblyylbbso..','..osbbgyygbbso..','..osbggggggbso..','..osgssssssgso..','..ossggggggsso..','...oooooooooo...','................','................','................','................','................']);
  sprite('prop_shrine_meadow',{o:'#161412',g:'#e8b33c',l:'#fff099',d:'#946218',w:'#a67443',e:'#38b552',c:'#5ef2ff'},['................','................','...oooooooooo...','..ogllllllllgo..','..ogwwgeegwwgo..','..oggggggggggo..','..ogddgccgddgo..','..ogwwewwewwgo..','..ogwwwwwwwwgo..','..ogddddddddgo..','..ooggggggggoo..','...oooooooooo...','................','................','................','................']);
  sprite('item_dew',{o:'#0f1c29',c:'#4ad4ff',l:'#b8f5ff',w:'#ffffff',b:'#1c7db8',g:'#ffd452',e:'#42cc65'},['................','.......oo.......','......oggo......','.....oeggeo.....','......occo......','.....oclcco.....','....oclwlcco....','...oclwwlcbco...','...oclclccbco...','...occcccbbco...','...ocbbbccbco...','....obbbbbbo....','.....oooooo.....','................','................','................']);
  sprite('ui_portal',{w:'#f5f2eb'},['................','................','.....wwwwww.....','...wwwwwwwwww...','...ww......ww...','..ww...ww...ww..','..ww..w..w..ww..','..ww..w..w..ww..','..ww...ww...ww..','..ww........ww..','..ww........ww..','..wwwwwwwwwwww..','..wwwwwwwwwwww..','................','................','................']);
  sprite('item_pour_tankard', {
    o: '#140c0a', m: '#6c7582', l: '#a8b4c4', d: '#3f4652',
    r: '#a81c2e', f: '#e35d6e', g: '#d9a441'
  }, [
    '................', '................', '................', '......f.........',
    '................', '....oooooo......', '...ofrrrfro.....', '...oggggggooo...',
    '...olmmdmmo.o...', '...olmmdmmooo...', '...oddddddo.....', '...oggggggo.....',
    '....oooooo......', '................', '................', '................'
  ]);
  sprite('item_pour_bottle', {
    o: '#140d0a', c: '#b8824a', k: '#784e26', g: '#3b5239',
    h: '#789e72', d: '#213022', p: '#e3d5b8', r: '#a8222e'
  }, [
    '................', '................', '......ooo.......', '......oco.......',
    '.....ookoo......', '.....oghgo......', '....ogggddo.....', '...oghggggdo....',
    '...ogpprppdo....', '...ogprprpdo....', '...ogpppppdo....', '...odddddddo....',
    '....ooooooo.....', '................', '................', '................'
  ]);
  const pourChalicePal = { o: '#140b0c', r: '#9e192b', h: '#e0485c', g: '#cf9b3c', l: '#f5d989', d: '#78501c' };
  const pourChaliceRows = [
    '................', '................', '................', '................',
    '....ooooooo.....', '...ohrrrrrro....', '...olgggggdo....', '....olgggdo.....',
    '.....oggdo......', '......ogdo......', '.....olggdo.....', '....oddddddo....',
    '.....oooooo.....', '................', '................', '................'
  ];
  sprite('item_pour_chalice', pourChalicePal, pourChaliceRows);
  sprite('item_pour', pourChalicePal, pourChaliceRows);
  sprite('item_pour_dram', {
    o: '#140c0a', g: '#b0a699', w: '#ede5d5', s: '#6e655c', a: '#c46a1f', l: '#f2ad49', d: '#6e2d0e'
  }, [
    '................', '................', '................', '................',
    '................', '....ooooooo.....', '...ogwwggggo....', '...ogllllldo....',
    '...ogwaaaado....', '...ogadddddo....', '....ogsssso.....', '....ogggggo.....',
    '.....ooooo......', '................', '................', '................'
  ]);
  sprite('ui_pour', { w: '#f5f2eb' }, [
    '................', '................', '....wwwwwwww....', '....ww....ww....',
    '....wwwwwwww....', '....wwwwwwww....', '.....wwwwww.....', '......wwww......',
    '.......ww.......', '.......ww.......', '.......ww.......', '.....wwwwww.....',
    '....wwwwwwww....', '................', '................', '................'
  ]);
  sprite('prop_twitch', {o:'#140c0a',w:'#784a28',l:'#a66b3c',d:'#472814',i:'#4b5563',h:'#8f9eb0',g:'#ffd452',y:'#fff7bd'}, [
    '....oooooooo....','..oolllwwdddoo..','.ooihhhhhhhiiio.','.olwwdwwdwwdddo.',
    'olwwdggygwwdddoo','olwwdgoygwwdddoo','oihhhhhhhhhiiiio','olwwdwwdggwdddoo',
    'olwwdwwdgywdddoo','.olwwdwwdwwdddo.','.ooihhhhhhhiiio.','..ooddddddddoo..',
    '....oooooooo....','................','................','................'
  ]);
  const goldRatPal={o:'#17100c',g:'#e8b030',l:'#fff2a6',d:'#966114',r:'#ff243c',p:'#d97e8a',w:'#ffffff'};
  const goldRatRows=['..............','......oo......','.....opgo.....','....oolllo....','...ollwllgoo..','..oggggggrggo.','ppoggddggggppo','.poooddddddoo.','....oo...oo...','..............','..............','..............'];
  sprite('en_goldrat',goldRatPal,goldRatRows);sprite('en_goldrat0',goldRatPal,goldRatRows);
  sprite('en_goldrat1',goldRatPal,['..............','..............','......oo......','.....opgo.....','...ooolllo....','..ogllwllggoo.','ppogggggrggppo','..oooddddddoo.','...oo.....oo..','..............','..............','..............']);
  sprite('prop_tab',{o:'#12080d',c:'#ded8cf',s:'#8f8780',r:'#8a1122',b:'#d9223a',w:'#9e6838',l:'#cf9557',g:'#ffd452'},[
    '................','.....cscc.......','...cs....sc.....','..c..rrrr..c....','.c..rrbbrrr.oo..','.c.rrbrrgrrowlo.','..c.rrrrrrowwgo.','...csrrrrrooo...','.....csssc......','................','................','................'
  ]);
  legacySprite('gear_clover', {
    o: '#120b14', e: '#2ecc5e', l: '#8aff9e', d: '#157a36',
    r: '#d9223a', p: '#ff6b81', g: '#ffd452'
  }, [
    '................', '...ooo....ooo...', '..olleoooolleo..',
    '..oleeoppoeedo..', '..oleerggreedo..', '...oooroorooo...'
  ]);
  legacySprite('gear_helmet', { o: '#14101c', m: '#8c96a8', l: '#cfd8e8', r: '#d93d4b' }, [
    '......rrrr......', '.....orrrro.....', '....oommmmoo....', '...ommllllmmo...',
    '...ommooommmo...', '...ommooommmo...', '....oommmmoo....'
  ]);
  legacySprite('gear_hood', { o: '#120d1a', p: '#3d2a52', d: '#211530', e: '#100a14', g: '#5ef2ff' }, [
    '.....oooooo.....', '....oppppppo....', '...opppddpppo...', '...opdeeeedpo...',
    '...opdeggedpo...', '...oopddddpoo...', '....oooooooo....'
  ]);
  legacySprite('gear_hat', { o: '#140f1c', p: '#4a2b69', g: '#ffd152' }, [
    '.......oo.......', '......oppo......', '.....oppppo.....', '.....oppppo.....',
    '....opggggpo....', '..ooppppppppoo..', '.oppppppppppppo.', '..oooooooooooo..'
  ]);
  legacySprite('gear_crown', {
    o: '#140c0a', g: '#e8b838', l: '#fff2a6', d: '#9c6818', r: '#d9263e', c: '#6be8ff'
  }, [
    '................', '..oo...oo...oo..', '.olgo.olgo.olgo.', '.oggo.oggo.oggo.',
    '.ogggoogggooggo.', '.oggggrrrrggggo.', '.ogcgggrrgggcgo.', '.odggggggggggdo.',
    '.oddddddddddddo.', '..oooooooooooo..'
  ]);
  legacySprite('shoe_hazmat', { o: '#14120e', y: '#f5cc2e', d: '#b58d14', k: '#222026', s: '#47454f' }, [
    '................', '................', '..oooo....oooo..', '.oyyyyo..oyyyyo.',
    '.oykkyo..oykkyo.', '.oyyyyo..oyyyyo.', '.oyddyo..oyddyo.', '.oyyyyo..oyyyyo.',
    '.oyyyyyo.oyyyyyo', '.oyddyyo.oyddyyo', '.okkkkko.okkkkko', '.ossssso.ossssso',
    '..ooooo...ooooo.'
  ]);
  legacySprite('shoe_jordans', { o: '#120d14', r: '#e62e3d', d: '#9c1925', w: '#f5f7fa', k: '#1e1c24' }, [
    '................', '................', '..oooo....oooo..', '.orrrro..orrrro.',
    '.orkkro..orkkro.', '.orwwro..orwwro.', '.orrrro..orrrro.', '.orrwwro.orrwwro',
    '.odrrwro.odrrwro', '.owwwwwo.owwwwwo', '.orrrrro.orrrrro', '..ooooo...ooooo.'
  ]);
  legacySprite('shoe_rollers', { o: '#11101a', p: '#5c3c92', c: '#48f5ff', w: '#e8edf5', y: '#ffd84d', k: '#2b2836' }, [
    '................', '................', '..oooo....oooo..', '.oppppo..oppppo.',
    '.opccpo..opccpo.', '.oppppo..oppppo.', '.opwwppo.opwwppo', '.okkkkko.okkkkko',
    '.oyokoyo.oyokoyo', '.oo.o.oo.oo.o.oo', '................'
  ]);
  legacySprite('shoe_nokia3310', { o: '#0d1018', n: '#24344d', s: '#98a6b5', g: '#8fd175', d: '#4f7a42', k: '#d8e0e8' }, [
    '................', '..oooo....oooo..', '.onnnno..onnnno.', '.onsnno..onsnno.',
    '.onggno..onggno.', '.ondgno..ondgno.', '.onsnno..onsnno.', '.onkknno.onkknno',
    '.onkkknno.nkkkno', '.onnnnnno.nnnnno', '..oooooo..ooooo.'
  ]);
  legacySprite('item_lamp', { o: '#161018', b: '#c48a3b', y: '#ffd859', w: '#fffbe0' }, [
    '......oooo......', '.....obbbbo.....', '......obbo......', '....oobbbboo....',
    '...obyyyyyybo...', '...obyywwyybo...', '...obyywwyybo...', '...obyyyyyybo...',
    '....oobbbboo....', '.....obbbbo.....', '......oooo......'
  ]);

  legacySprite('wpn_sword', { o: '#14101a', l: '#e2ebf5', m: '#94a6ba', g: '#e8b648', b: '#754624' }, [
    '............oo..', '...........ollo.', '..........ollmo.', '.........ollmo..',
    '........ollmo...', '.......ollmo....', '......ollmo.....', '....ooolmo......',
    '...oggggo.......', '....ooggo.......', '...obboo........', '..obbo..........',
    '..ooo...........'
  ]);
  legacySprite('wpn_katana', { o: '#12101a', w: '#ffffff', m: '#a8d0eb', g: '#f2c14e', r: '#b5283a' }, [
    '.............oo.', '............owo.', '...........owmo.', '..........owmo..',
    '.........owmo...', '........owmo....', '.......owmo.....', '......owmo......',
    '.....owmo.......', '....oggo........', '...orro.........', '..orro..........',
    '.orro...........', '..oo............'
  ]);
  legacySprite('wpn_flame', { o: '#1c0d10', y: '#fff078', f: '#ff8a24', r: '#e02f2f', g: '#d99a32', b: '#5c2c16' }, [
    '...........yyo..', '..........yffyo.', '.........yfrfyo.', '........yfrfyo..',
    '.......yfrfyo...', '......yfrfyo....', '.....yfrfyo.....', '....ooffoo......',
    '...oggggo.......', '....ooggo.......', '...obboo........', '..obbo..........',
    '..ooo...........'
  ]);
  legacySprite('wpn_bow', { o: '#140e1c', b: '#945d31', c: '#6ef4ff' }, [
    '.....oooo.......', '....obbbbo......', '...obbo..co.....', '..obbo....co....',
    '..obo..cc..co...', '..obo.cccc.co...', '..obo..cc..co...', '..obbo....co....',
    '...obbo..co.....', '....obbbbo......', '.....oooo.......'
  ]);
  legacySprite('wpn_colt', { o: '#14101a', m: '#8c99ab', g: '#e8b34a', b: '#784422' }, [
    '................', '................', '................', '....oooooooooo..',
    '...ommmggggmmmo.', '...ommmggggmmmo.', '...oommmmmmooo..', '....obbo..oo....',
    '...obbo.........', '...obbo.........', '...ooo..........'
  ]);
  legacySprite('wpn_laser', { o: '#0e1320', s: '#7d8fa6', c: '#33f5ff', w: '#ffffff' }, [
    '................', '................', '................', '..ooooooooooooo.',
    '.ossscccwccsssco', '.ossccccwccsssco', '..oooossssssooo.', '...osso...oo....',
    '..osso..........', '..ooo...........'
  ]);

  const iron = { o: '#141213', m: '#7d8282', l: '#c4c5b7', b: '#63432e', g: '#ac8c50', r: '#823e34' };
  legacySprite('wpn_icehammer', {
    o: '#070a12', k: '#1e2430', m: '#566275', s: '#8fa0b5',
    w: '#e8fbff', c: '#75e4ff', b: '#2a85b0', d: '#143b59', h: '#3b2922', g: '#b8c4d4'
  }, [
    '..........oo...oo...',
    '.........osko.okso..',
    '.......oooskkkkksoo.',
    '......okmwwccccbmkko',
    '.....okmwccwwccbbmko',
    '....osmwccwccbbdbmko',
    '....okmccbcbdddbbmko',
    '.....okmbbdddbddmko.',
    '......ookmddddmkoo..',
    '.......ookkkkkkoo...',
    '........ooshkkoo....',
    '........ohkho.......',
    '.......ohkho........',
    '......ohkho.........',
    '.....ohkho..........',
    '....ohkho...........',
    '...ohkho............',
    '..okkko.............',
    '.osgso..............',
    '..ooo...............'
  ], 20, 20);
  legacySprite('wpn_mudmud', { o: '#1a110b', m: '#8c5a32', l: '#b88252', d: '#52321b', g: '#6b4c2e', s: '#d6b485' }, [
    '..........oooo..', '.........olmmmo.', '........olmmmddo', '.......olmmmdmgo',
    '......olmmmddgo.', '.....olmmmdggo..', '....olmmmdggo...', '....ommmddoo....',
    '.....omddo......', '....osddo.......', '...osddo........', '..osddo.........',
    '..ommo..........', '...oo...........'
  ]);
  legacySprite('wpn_vampire', { o: '#14080e', r: '#e63956', d: '#8f162e', w: '#ffc2cf', k: '#2b202b', g: '#c99b49' }, [
    '.............oo.', '............owo.', '...........owro.', '..........owrdo.',
    '.........owrdo..', '........owrdo...', '.......owrdo....', '.....oowrdo.....',
    '....okkrkko.....', '...ok.oggo.o....', '......okko......', '.....okko.......',
    '....orro........', '.....oo.........'
  ]);
  const GHOSTRAFFE_PAL = {o:'#141712',b:'#875628',y:'#e3c76b',l:'#faf2b8',d:'#a88438',e:'#54ff9f',g:'#9cf5b2',m:'#1c5e3a',w:'#ffffff'};
  sprite('wpn_ghostraffe', GHOSTRAFFE_PAL, [
    '.....oo..oo.....', '.....ob..bo.....', '.....oy..yo.....', '...ooyyyyyyooo..',
    '..oyllyyeeylllo.', '.oyybyyyeeyllllo', '.oyyyyyddommwwoo', '..oyyyddommmmmo.',
    '...ooyddoyddddo.', '....oybo.ooooo..', '...oygo.........', '..ogego.........',
    '.og.go..........', '.o..o...........', '................', '................'
  ]);
  sprite('fx_ghostraffe_head_open', GHOSTRAFFE_PAL, [
    '....oo...oo.......', '....ob...bo.......', '....oy...yo.......', '..ooyyyyyyoooo....',
    '.oyyllyyeeyllloo..', 'oyybyyyyeeylllloo.', 'oyyyyyyddoommwmwwo', 'oyybyyddommmmmmmmo',
    '.oyyyddommmmmmmmo.', '..ooyddoommmwmmwwo', '....oooyyddddddddo', '.......oooooooooo.'
  ]);
  sprite('fx_ghostraffe_head_shut', GHOSTRAFFE_PAL, [
    '....oo...oo.......', '....ob...bo.......', '....oy...yo.......', '..ooyyyyyyoooo....',
    '.oyyllyyeeyllloo..', 'oyybyyyyeeylllloo.', 'oyyyyyyddyyyyllllo', 'oyybyyddyywywywyyo',
    '.oyyydddddddddddo.', '..ooyyoooooooooo..', '..................', '..................'
  ]);
  sprite('proj_cud', {o:'#0c2618',d:'#268c4a',g:'#54ff9f',l:'#c8ffda',w:'#ffffff',y:'#e6d27a'}, [
    '....oooo....', '..oodggdoo..', '.odggllggdo.', 'odgllwwyggdo',
    'odglwwllggdo', 'odggllllggdo', '.odggggggdo.', '..ooddddoo..', '....oooo....'
  ]);
  legacySprite('wpn_crossbow', iron, [
    '................', '..........oo....', '.........omlo...', '....oo..omlo....',
    '...obbooglo.....', '...obbbglo......', '....obglo.......', '.....glo........',
    '....globbbo.....', '...glo.obbbo....', '..olo...obbo....', '..oo.....oo.....',
    '................'
  ]);
  legacySprite('wpn_grass', {
    o: '#0c1f10', l: '#b9ff78', g: '#49cc54', m: '#268c3a', d: '#155425', b: '#3b2a1c'
  }, [
    '.............oo.', '............olo.', '...........olgo.', '..........olgmo.',
    '.........olgmo..', '........olgmo...', '.......olgmo....', '......olgmmo....',
    '.....olgmdo.....', '....oomddo......', '...ogmmgo.......', '...odddo........',
    '..obddo.........', '.obbo...........', '..oo............'
  ]);

  const grave = { o: '#111211', m: '#74766c', l: '#bbbaa1', b: '#4f3e2c', r: '#752d29', e: '#d1a67b', s: '#aa9578' };
  legacySprite('en_arbalist', grave, [
    '.....oooooo.....', '....ommmmmmo....', '...omllllllmo...', '...ollooolllo...',
    '...olslllsllo...', '....oolllloo....', '..ooobbbbbbooo..', '..olobbrbbbolo..',
    '...obbbbbbbbo...', '..ommmmmmmmmmo..', '..oolllllllloo..', '...obbb..bbbo...',
    '...omm....mmo...', '...ooo....ooo...'
  ]);
  legacySprite('en_spitter', { o: '#14160e', g: '#626b38', l: '#9eaa62', d: '#343b21', r: '#b47b43', w: '#c5bd8b' }, [
    '................', '......oooo......', '....ooggggoo....', '...oggrggrggo...',
    '..oggggwwggggo..', '..oggwwoowwggo..', '.ooggggddggggoo.', 'oggggddddddggggo',
    'olggddddddddgglo', '.ollggggggggllo.', 'oogggoo..oogggoo', '.ooo........ooo.'
  ]);
  legacySprite('en_wraith', { o: '#111515', c: '#7e908a', l: '#b5c6ba', d: '#354341', w: '#d0c8a5' }, [
    '.....oooooo.....', '....occcccco....', '...occlllccco...', '...ocdooodcco...',
    '...ocdwdwdcco...', '....ocdddcco....', '..oooccccccooo..', '.occcddddddccco.',
    '.occcddddddccco.', '..occddddddcco..', '...ocddddddco...', '...occcddccco...',
    '....occdcco.....', '.....occco......', '......o.o.......'
  ]);
  const CULTIST_ROWS = [
    '.......oo.......', '......orro......', '.....orllro.....', '....orllllro....',
    '...orrrddrrro...', '...ordeooedro...', '....oorddroo....', '..ooorrrrrrooo..',
    '.olrorrggrrorlo.', '.oooorrggrroooo.', '....orrddrro....', '...orrrddrrro...',
    '..orrrrddrrrro..', '..oooooooooooo..'
  ];
  legacySprite('en_cultist', {
    o: '#130c0b', r: '#5e2826', l: '#91473a', d: '#2c1719', g: '#ad8f53', e: '#d8bb7e'
  }, CULTIST_ROWS);
  legacySprite('en_cultist_hp_dmg', {
    o: '#12090a', r: '#591d22', l: '#8f3436', d: '#260d12', g: '#e8b34a', e: '#ff4238'
  }, CULTIST_ROWS);
  legacySprite('en_cultist_hp_spd', {
    o: '#100a14', r: '#452642', l: '#73456b', d: '#1f1021', g: '#c9a66b', e: '#d18cff'
  }, CULTIST_ROWS);
  legacySprite('en_cultist_dmg_spd', {
    o: '#101012', r: '#4a433d', l: '#786e63', d: '#211e1c', g: '#d9c589', e: '#ff9c42'
  }, CULTIST_ROWS);

  const cats = [
    '................', '................', '...oo......oo...', '..oppo....oppo..',
    '..occcooooccco..', '..occcccccccco..', '..oceccccccceo..', '..occccppcccco..',
    '...occcccccco...', '...occccccccoco.', '..occccccccccoo.', '..occcccccccco..',
    '...occo..occo...', '...ooo....ooo...'
  ];
  legacySprite('cat_orange', { o: '#1c1218', c: '#f2994a', p: '#ffbfd2', e: '#1d1424' }, cats);
  legacySprite('cat_tux', { o: '#0e0b14', c: '#2e2b3b', p: '#ffffff', e: '#69ff94' }, cats);
  legacySprite('barkeep', { o: '#140f1a', b: '#784828', s: '#f2c79d', e: '#1c1322', w: '#efe6d5', g: '#e0a94c', r: '#7d2834', d: '#362621' }, [
    '.....oooooo.....', '....obbbbbbo....', '...obssssssbo...', '...osesssseso...',
    '...osbbssbbso...', '....oobbbboo....', '...oowwwwwwoo...', '..oowwggggwwoo..',
    '..oowwwwwwwwoo..', '...oorrrrrroo...', '...oorrrrrroo...', '...oodd..ddoo...',
    '....oo....oo....'
  ]);

  legacySprite('merchant_vampire', {
    o: '#0c0610', h: '#1c1526', p: '#ede4f0', r: '#b81d38',
    d: '#590d1e', g: '#e6b84c', w: '#ffffff', c: '#3b1526'
  }, [
    '.....oooooo.....', '....ohhhhhho....', '...ohppppppbo...', '...oprpppprpo...',
    '...opppwwpppo...', '..roooppppooor..', '.orrrggggggrrro.', '.orrrddddddrrro.',
    '.orrrddggddrrro.', '.orrrddddddrrro.', '..orrdd..ddrro..', '..orrd....drro..',
    '...ooo....ooo...'
  ]);

  const THIEF_UPPER_BASE = [
    '.....oooooo.....', '....oddddddo....', '...odssssssdo...', '...odeeeeeedo...',
    '...odrrrrrrdo...', '....ooddddoo....', '...ooddddddoo...', '..oooddggddooo..',
    '..osooddddooso..', '...ooddddddoo...'
  ];
  const THIEF_UPPER_BANDOLIER = [
    '.....oooooo.....', '....oddddddo....', '...odssssssdo...', '...odeeeeeedo...',
    '...odrrrrrrdo...', '....ooddddoo....', '...oodtddddoo...', '..oooddgtddooo..',
    '..osoodddtooso..', '...ooddddddoo...'
  ];
  const THIEF_UPPER_HARNESS = [
    '.....oooooo.....', '....oddddddo....', '...odssssssdo...', '...odeeeeeedo...',
    '...odrrrrrrdo...', '....ooddddoo....', '...oodkddkdoo...', '..oooddggddooo..',
    '..osodkddkdoso..', '...ooddddddoo...'
  ];

  // Option A: Sleek Seated Magic Carpet (2-frame fluttering corner tassels)
  const THIEF_CARPET_F0 = [
    '.ooooddddddoooo.',
    'ofpccccppccccpfo',
    '.ofoooooooooofo.'
  ];
  const THIEF_CARPET_F1 = [
    'f.oooddddddooo.f',
    'oopccccppccccpoo',
    '..oooooooooooo..'
  ];

  const THIEF_CARPET_PAL = { c: '#6e192a', p: '#a82c42', f: '#d9a841' };
  const THIEF_PAL  = { o: '#100c17', d: '#2f293d', s: '#e8bc96', e: '#ffef70', r: '#b52437', g: '#ffd147', ...THIEF_CARPET_PAL };
  const THIEF_MOSS = { o: '#0c1210', d: '#243b33', s: '#e8bc96', e: '#f5eb8c', r: '#b52437', g: '#e8c458', ...THIEF_CARPET_PAL };
  const THIEF_BAND = { o: '#100c17', d: '#292438', s: '#e8bc96', e: '#ffef70', r: '#b52437', g: '#ffd147', t: '#b88a3d', ...THIEF_CARPET_PAL };
  const THIEF_HARN = { o: '#100c17', d: '#282538', s: '#e8bc96', e: '#ffef70', r: '#b52437', g: '#cfd9e8', k: '#8e9eb5', ...THIEF_CARPET_PAL };

  legacySprite('en_thief',          THIEF_PAL,  [...THIEF_UPPER_BASE,      ...THIEF_CARPET_F0]);
  legacySprite('en_thief0',         THIEF_PAL,  [...THIEF_UPPER_BASE,      ...THIEF_CARPET_F0]);
  legacySprite('en_thief1',         THIEF_PAL,  [...THIEF_UPPER_BASE,      ...THIEF_CARPET_F1]);
  legacySprite('en_thief_hp_dmg0',  THIEF_MOSS, [...THIEF_UPPER_BASE,      ...THIEF_CARPET_F0]);
  legacySprite('en_thief_hp_dmg1',  THIEF_MOSS, [...THIEF_UPPER_BASE,      ...THIEF_CARPET_F1]);
  legacySprite('en_thief_hp_spd0',  THIEF_BAND, [...THIEF_UPPER_BANDOLIER, ...THIEF_CARPET_F0]);
  legacySprite('en_thief_hp_spd1',  THIEF_BAND, [...THIEF_UPPER_BANDOLIER, ...THIEF_CARPET_F1]);
  legacySprite('en_thief_dmg_spd0', THIEF_HARN, [...THIEF_UPPER_HARNESS,   ...THIEF_CARPET_F0]);
  legacySprite('en_thief_dmg_spd1', THIEF_HARN, [...THIEF_UPPER_HARNESS,   ...THIEF_CARPET_F1]);
  const bat = { o: '#100917', p: '#5c2f6e', b: '#382045', r: '#ff3b52', w: '#ffffff' };
  legacySprite('en_bat0', bat, [
    '................', '................', 'oo............oo', 'oppo..oooo..oppo',
    'opppoobbbboopppo', '.oppobbrrbboopo.', '..ooobbbbbbooo..', '....obwbbwbo....',
    '.....obbbbo.....', '......oooo......'
  ]);
  legacySprite('en_bat1', bat, [
    '................', '................', '......oooo......', '.....obbbbo.....',
    '....obbrrbbo....', '..ooobbbbbbooo..', '.oppobwbbwboopo.', 'opppoobbbboopppo',
    'oppo..oooo..oppo', 'oo............oo'
  ]);
  legacySprite('en_skeleton', { o: '#120e1a', w: '#e6e1d3' }, [
    '.....oooooo.....', '....owwwwwwo....', '...owwwwwwwwo...', '...owoowwoowo...',
    '...owwwwwwwwo...', '....owowowwo....', '.....oooooo.....', '...oowwwwwwoo...',
    '..owoowwwwoowo..', '..ow..owwo..wo..', '......owwo......', '.....ow..wo.....',
    '....ow....wo....', '....oo....oo....'
  ]);
  const SKEL_SILVER_PAL = { o: '#0e0d17', w: '#bac6d9', r: '#f01e34', d: '#9e1124' };
  const SKEL_DRIP_ROWS = [
    '.....oooooo.....', '....owwwwwwo....', '...owwwwwwwwo...', '...owrrwwrrwo...',
    '...owrdwwdrwo...', '....oroworwo....', '.....oooooo.....', '...oordwwdroo...',
    '..owoowddwoowo..', '..ow..owwo..wo..', '......owwo......', '.....ow..wo.....',
    '....ow....wo....', '....oo....oo....'
  ];
  const SKEL_EYES_ROWS = [
    '.....oooooo.....', '....owwwwwwo....', '...owwwwwwwwo...', '...owrrwwrrwo...',
    '...owwwwwwwwo...', '....owowowwo....', '.....oooooo.....', '...oowwwwwwoo...',
    '..owoowwwwoowo..', '..ow..owwo..wo..', '......owwo......', '.....ow..wo.....',
    '....ow....wo....', '....oo....oo....'
  ];
  legacySprite('en_skeleton_hp_dmg',  SKEL_SILVER_PAL, SKEL_DRIP_ROWS);
  legacySprite('en_skeleton_hp_spd',  SKEL_SILVER_PAL, SKEL_EYES_ROWS);
  legacySprite('en_skeleton_dmg_spd', SKEL_SILVER_PAL, SKEL_EYES_ROWS);
  legacySprite('en_zombie', { o: '#101410', g: '#6ba859', d: '#3c6334', r: '#ff4242', b: '#524034' }, [
    '.....oooooo.....', '....oggggggo....', '...oggggggggo...', '...ogrrggrrgo...',
    '...oggggggggo...', '....oogddgoo....', '..ooobbbbbbooo..', '.oggobbbbbboggo.',
    '.ooo.obbbbo.ooo.', '.....oddddo.....', '....odd..ddo....', '....odd..ddo....',
    '....ooo..ooo....'
  ]);
  legacySprite('en_sludge', { o: '#0c1f12', l: '#6eff54', g: '#25b840', w: '#e6ff99' }, [
    '................', '................', '......oooo......', '....oolllloo....',
    '...ollllllllo...', '..ollwwllwwllo..', '..olloolloollo..', '.olllllgglllllo.',
    '.ollggllllggllo.', '.olgggggggggglo.', 'oolggggggggggloo', 'oooggggggggggooo',
    '.oooooooooooooo.'
  ]);
  legacySprite('en_wolf', { o: '#12101a', g: '#7a8091', d: '#4f5566', w: '#e6ebf5', r: '#ffd23f' }, [
    '................', '................', '..oo......oo....', '.oggo....oggo...',
    '.ogggoooogggo...', '.ogggrgggrgggo..', '..oggggggggggo..', '..ooggwwwwggo...',
    '...ogggggggggoo.', '..oggggggggggggo', '..ogggddddgggggo', '..ogg......ggo..',
    '..ooo......ooo..'
  ]);
  const KNIGHT_PAL = {
    o: '#0e0b14', d: '#363d4d', m: '#6b778c', l: '#bac6db',
    b: '#bf8a39', k: '#6e4918', r: '#d92b40', w: '#ff99a8'
  };
  const KNIGHT_F0_ROWS = [
    '......rrrr......', '.....orrrro.....', '....oommmmoo....', '...omllllllmo...',
    '...omorrrromo...', '.oooomdmmdmoooo.', 'olbommbmmbmmoblo', 'ol.ommdmmdmmo.lo',
    'ol.ommbmmbmmo.lo', 'oloommdmmdmmoolo', '.oo.oodmmdoo.oo.', '....omdoodmo....',
    '....oddooddo....', '....ooo..ooo....'
  ];
  const KNIGHT_F1_ROWS = [
    '......rrrr......', '.....orrrro.....', '....oommmmoo....', '...omllllllmo...',
    '...omorrrromo...', '..ooomdmmdmooo..', '.oolbmbmmbmbloo.', '.olllmdmmdmlllo.',
    '.olllmbmmbmlllo.', '..ooomdmmdmooo..', '....oodmmdoo....', '....omdoodmo....',
    '....oddooddo....', '....ooo..ooo....'
  ];
  legacySprite('en_knight',  KNIGHT_PAL, KNIGHT_F0_ROWS);
  legacySprite('en_knight0', KNIGHT_PAL, KNIGHT_F0_ROWS);
  legacySprite('en_knight1', KNIGHT_PAL, KNIGHT_F1_ROWS);
  legacySprite('en_mummy', { o: '#171310', t: '#dfd1a7', d: '#9c8c65', c: '#6eff9e' }, [
    '.....oooooo.....', '....otttttto....', '...otddttddto...', '...otccttccto...',
    '...otttttttto...', '....ootddtoo....', '..ooottttttooo..', '.ottotdttdtotto.',
    '.ooo.otttto.ooo.', '.....otddto.....', '....ott..tto....', '....otd..dto....',
    '....ooo..ooo....'
  ]);
  legacySprite('en_bear', { o: '#140c0a', b: '#734427', d: '#4a2915', s: '#b58057', r: '#ff6640' }, [
    '...oo......oo...', '..obboooooobbo..', '..obbbbbbbbbbo..', '..obbrbbbbrbbo..',
    '..obbbssssbbbo..', '..obbbsoosbbbo..', '.oobbbbbbbbbboo.', 'obbbbbbbbbbbbbbo',
    'obbbddddddddbbbo', 'obbbbbbbbbbbbbbo', '.oobbb....bbboo.', '..obbb....bbbo..',
    '..oooo....oooo..'
  ]);
  legacySprite('en_vampire', { o: '#0e0814', d: '#1f1829', p: '#e8e0eb', r: '#d1263d', w: '#ffffff' }, [
    '.....oooooo.....', '....oddddddo....', '...odppppppdo...', '...oprpppprpo...',
    '...opppwwpppo...', '..roooppppooor..', '.orrrddrrddrrro.', '.orrrddddddrrro.',
    '.orrrddddddrrro.', '..orrdd..ddrro..', '..orrd....drro..', '...ooo....ooo...'
  ]);
  legacySprite('en_vampire1', {
    o: '#0e0814', d: '#1f1829', p: '#e8e0eb', r: '#d1263d', w: '#ffffff'
  }, [
    '.....oooooo.....', '....oddddddo....', '...odppppppdo...', '...oprpppprpo...',
    '...oppwoowppo...', '..rooopoopooor..', '.orrrddrrddrrro.', '.orrrddddddrrro.',
    '.orrrddddddrrro.', '..orrdd..ddrro..', '..orrd....drro..', '...ooo....ooo...'
  ]);
  legacySprite('en_ogre', { o: '#0f170d', g: '#5a8f43', r: '#ff4238', w: '#fff4d6', b: '#6e4526' }, [
    '....oooooooo....', '...oggggggggo...', '..oggrgggggrgo..', '..oggggggggggo..',
    '..oggwggggwggo..', '.oooggggggggooo.', 'ogggggbbbbgggggo', 'oggggbbbbbbggggo',
    'oggggbggggbggggo', 'oogggbbbbbbgggoo', '.ooggg....gggoo.', '..oggg....gggo..',
    '..oooo....oooo..'
  ]);
  const DM_PAL_BASE = { o: '#0d0912', d: '#231e2c', m: '#474154', l: '#7e7891', b: '#bf8a39', k: '#6e4719', r: '#ff2b3d', v: '#991224', y: '#ffb82e', w: '#fff6bd', t: '#cbbd9c' };
  const DM_PAL_HP_DMG = DM_PAL_BASE; // Crimson Charge (Base config)
  const DM_PAL_HP_SPD = { ...DM_PAL_BASE, r: '#ff991f', v: '#9c4b0e', y: '#ffe159', w: '#ffffff' }; // Sulfur Core
  const DM_PAL_DMG_SPD = { ...DM_PAL_BASE, r: '#b54dff', v: '#5e1a94', y: '#e0a6ff', w: '#f8ebff' }; // Aether Mine

  // Row helpers for tick legs 2-frame patterns
  const sym = s => s + s.split('').reverse().join('');
  const makeTickRows = (l9, l10, l11, l12) => [
    sym('.....ooo'), sym('....omlm'), sym('.oo.obkb'), sym('ol.omvrm'),
    sym('o..oobkb'), sym('.oo.odmd'), sym('ol..oddd'), sym('o..oodrd'),
    sym('.oo.oydo'), l9, l10, l11, l12, '........'
  ];

  legacySprite('en_dynamiter0', DM_PAL_BASE, makeTickRows(sym('ol..ob.b'), sym('o..o.o..'), sym('..ol....'), sym('..o.....')));
  legacySprite('en_dynamiter1', DM_PAL_BASE, makeTickRows(sym('ol..ob.b'), sym('o..ooo..'), sym('..ol..ol'), sym('..o....o')));

  legacySprite('en_dynamiter_hp_dmg0', DM_PAL_HP_DMG, makeTickRows(sym('ol..ob.b'), sym('o..o.o..'), sym('..ol....'), sym('..o.....')));
  legacySprite('en_dynamiter_hp_dmg1', DM_PAL_HP_DMG, makeTickRows(sym('ol..ob.b'), sym('o..ooo..'), sym('..ol..ol'), sym('..o....o')));

  legacySprite('en_dynamiter_hp_spd0', DM_PAL_HP_SPD, makeTickRows(sym('ol..ob.b'), sym('o..o.o..'), sym('..ol....'), sym('..o.....')));
  legacySprite('en_dynamiter_hp_spd1', DM_PAL_HP_SPD, makeTickRows(sym('ol..ob.b'), sym('o..ooo..'), sym('..ol..ol'), sym('..o....o')));

  legacySprite('en_dynamiter_dmg_spd0', DM_PAL_DMG_SPD, makeTickRows(sym('ol..ob.b'), sym('o..o.o..'), sym('..ol....'), sym('..o.....')));
  legacySprite('en_dynamiter_dmg_spd1', DM_PAL_DMG_SPD, makeTickRows(sym('ol..ob.b'), sym('o..ooo..'), sym('..ol..ol'), sym('..o....o')));
  legacySprite('en_warlock', { o: '#10081c', p: '#5d268c', d: '#1c0f2e', e: '#10081a', c: '#ff4af6', g: '#ffd147' }, [
    '.......oo.......', '......oppo......', '.....oppppo.....', '....oppppppo....',
    '..ooppppppppoo..', '...oddeeeeddo...', '...oddecceddo...', '....ooppppoo....',
    '...oppppppppo...', '..opppggggpppo..', '..oppppppppppo..', '..oppppppppppo..',
    '...oooooooooo...'
  ]);
  legacySprite('en_minotaur', { o: '#140c0a', w: '#f0e4c8', b: '#783424', d: '#451a12', r: '#ff3838', g: '#ffd047' }, [
    'ww............ww', 'wwo..oooooo..oww', '.wwoobbbbbbooww.', '..oobbrbbrbboo..',
    '...obbbbbbbbo...', '...obbbggbbbo...', '..oobbbbbbbboo..', '.obbbbbddbbbbbo.',
    '.obbbbddddbbbbo.', '.obbbbbddbbbbbo.', '..oobbb..bbboo..', '...obbb..bbbo...',
    '...oooo..oooo...'
  ]);
  legacySprite('en_lich', {
    o: '#060912', g: '#cfa13c', r: '#ff2952', c: '#4ef5ff',
    w: '#e3f8ff', l: '#a9d8eb', s: '#547991', d: '#111e33', p: '#234063'
  }, [
    '..g...g...g.....', '..gg.ggg.gg.....', '..grgggggrg.....', '..oollllloo.....',
    '.olslllllllo....', '.olsooloollo....', '.olsocolcollllo.', '.olsllllllsooo..',
    '..osowowowso....', '..oowwwwwwoo....', '.poowwllwwwoop..', 'oppcowwwwwocppo.',
    'opppddowwddpppo.', '.opppddddddpppo.', '..oppddccddppo..', '..o.op....po.o..'
  ]);
  const makeVoidWarlockRows = (b0, b1, b2, b3) => [
    '......oooo......', '.....oppppo.....', '....opmppmpo....', '...opmppppmo....',
    '..ooppppppppoo..', '..odddoooodddo..', '..oddvvoovvddo..', '...oopggggpoo...',
    '.oopppmmmmpppoo.',
    'ompppm' + b0 + 'mpppmo',
    'oopppm' + b1 + 'mpppoo',
    '..oppp' + b2 + 'pppo..',
    '..oppp' + b3 + 'pppo..',
    '...o.oppppo.o...'
  ];
  legacySprite('en_void_warlock', {
    o: '#090412', d: '#1b0b2e', p: '#4a1775', m: '#7d2ae8',
    v: '#ff3df0', c: '#a66bff', g: '#d6a449'
  }, makeVoidWarlockRows('dddd', 'dddd', 'dddd', 'dddd'));
  const VW_WARDEN_PAL = {
    o: '#090412', d: '#1b0b2e', p: '#421469', m: '#7326d9',
    v: '#ff3df0', t: '#a66bff', g: '#d6a449'
  };
  legacySprite('en_void_warlock_hp_dmg',  VW_WARDEN_PAL, makeVoidWarlockRows('dttd', 'tddt', 'tddt', 'dttd'));
  legacySprite('en_void_warlock_hp_spd',  VW_WARDEN_PAL, makeVoidWarlockRows('tddt', 'dttd', 'tddt', 'dttd'));
  legacySprite('en_void_warlock_dmg_spd', VW_WARDEN_PAL, makeVoidWarlockRows('tddt', 'tddt', 'tddt', 'tddt'));
  legacySprite('en_dread_skeleton', {
    o: '#0d060a', w: '#c9b7b0', d: '#7a6363', r: '#ff2e4c', c: '#48f5ff', k: '#241019'
  }, [
    '....oooooooo....', '...owwwwwwwwo...', '..owdwwwwwwdwo..', '..owrrwddwrrwo..',
    '..owwwddddwwwo..', '...owowwwowwo...', '....oooooooo....', '.rroowwwwwwoorr.',
    'r.owdowddwodwo.r', '..o..owkkwo..o..', '.....owddwo.....', '....owd..dwo....',
    '...owd....dwo...', '...oo......oo...'
  ]);

  legacySprite('barrel', { o: '#140d0a', b: '#8f562e', d: '#693c1e', m: '#5d6878' }, [
    '....oooooooo....', '...obbbbbbbbo...', '..ommmmmmmmmmo..', '..obbbddddbbbo..',
    '..obbbddddbbbo..', '..ommmmmmmmmmo..', '..obbbddddbbbo..', '..obbbddddbbbo..',
    '..ommmmmmmmmmo..', '...obbbbbbbbo...', '....oooooooo....'
  ]);
  legacySprite('chest', { o: '#170f0a', b: '#8c4c23', d: '#5e3115', g: '#d99c34', y: '#fff08a' }, [
    '................', '................', '..oooooooooooo..', '.obbbbbbbbbbbbo.',
    '.obggggggggggbo.', '.obbbbbggbbbbbo.', '.ogggggyygggggo.', '.obbbbbggbbbbbo.',
    '.obddddddddddbo.', '.obddddddddddbo.', '..oooooooooooo..'
  ]);
  legacySprite('coin', { o: '#2b1808', y: '#ffcf33', g: '#d98a1c', w: '#fff9b8' }, [
    '.....oooooo.....', '....oyyyyyyo....', '...oyywwwwyyo...', '...oyywggwyyo...',
    '...oyywggwyyo...', '...oyyggggyyo...', '....oyyyyyyo....', '.....oooooo.....'
  ], 8);
  legacySprite('gem', { o: '#101424', c: '#ff427b', d: '#a61442', w: '#ffcce0' }, [
    '......oooo......', '.....occcco.....', '....ocwccddo....', '...ocwccccddo...',
    '....occccddo....', '.....ocdddo.....', '......oooo......'
  ], 8);
  legacySprite('vial', { o: '#140e21', b: '#a86e3b', w: '#d6f5ff', p: '#bf4aff', c: '#66f5ff' }, [
    '......oooo......', '.....obbbbo.....', '......owwo......', '.....owppwo.....',
    '....owppppwo....', '...owppccppwo...', '...owppppppwo...', '....owppppwo....',
    '.....oooooo.....'
  ], 11);
  legacySprite('reliquary', { o: '#170e0a', g: '#ffd242', d: '#b06d15', c: '#48f5ff', w: '#ffffff' }, [
    '......gggg......', '.....gwwwwg.....', '....gwccccwg....', '...gwccwwccwg...',
    '..ggwccwwccwgg..', '.gddgwccccwgddg.', '..gggwccccwggg..', '...gggwwwwggg...',
    '....gggggggg....', '.....gddddg.....', '....gggggggg....', '....oooooooo....'
  ]);
  legacySprite('scholar', {
    o: '#120d1a', h: '#d4dce6', s: '#f0c59e', e: '#1d1626',
    r: '#2c4c6e', d: '#1a2f47', g: '#e0b34c', p: '#e8d9b5'
  }, [
    '.....oooooo.....', '....ohhhhhho....', '...ohssssssho...', '...osesssseso...',
    '...ohswwwwsho...', '....oohhhhoo....', '..ooorrrrrrooo..', '.orrogrrrrgorro.',
    '.opoorrrrrrooro.', '.oppooodddooroo.', '..ooorrddrrroo..', '....orr..rro....',
    '....ooo..ooo....'
  ]);
  legacySprite('scroll_quest', {
    o: '#1a100c', p: '#f0dfc0', d: '#bfa375', r: '#b8253b', g: '#ffd84d', c: '#6be8ff'
  }, [
    '................', '....oooooooo....', '...oppppppppo...', '..opppddddpppo..',
    '..opppccccpppo..', '..oopprrrrppoo..', '...opprggpppo...', '...opprrrrppo...',
    '..ooppddddppoo..', '..oppppppppppo..', '...opddddddpo...', '....oooooooo....'
  ]);
  legacySprite('diamond', {
    o: '#0c1c2e', w: '#ffffff', l: '#b8f4ff', c: '#4be2ff', b: '#1f8fc4'
  }, [
    '....oooooooo....', '...owllllllco...', '..owwllclccboo..', '.owwwlcllcccboo.',
    '..owllcccccbbo..', '...olccccbbbo...', '....occcbbbo....', '.....ocbbbo.....',
    '......obbo......', '.......oo.......'
  ], 10);

  const icePal = {
    '0': 'rgba(7, 12, 20, 0.78)',
    '1': 'rgba(13, 24, 38, 0.74)',
    '2': 'rgba(22, 42, 62, 0.78)',
    '3': 'rgba(40, 74, 98, 0.82)',
    '4': 'rgba(84, 138, 166, 0.88)',
    '5': 'rgba(162, 214, 232, 0.94)',
    '6': '#e6fbff'
  };

  legacySprite('fx_ice_prison', icePal, [
    '.......6........', '...5..565.......', '..54..454...5...', '..433.343..54...',
    '.542232322343...', '.431.....12345..', '.42.......2344..', '.32..5.....234..',
    '.31.54.....123..', '.31.4......123..', '.42.......2134..', '.432.....23244..',
    '.54322.2234354..', '..54323434544...', '.5434454434535..', '..000000000000..'
  ]);

  legacySprite('ice_deep0', icePal, [
    '112211101122211112211011',
    '123321011234321123210112',
    '234320122345432232101223',
    '123201233465421221012332',
    '112012343243211110123421',
    '010123453122101101234321',
    '101233242111011012332110',
    '112321132110121123211101',
    '223211021101232232110112',
    '122110111012343321011223',
    '111101220123454210122343',
    '011012321234653201233454',
    '100123432345432112344343',
    '111234543343211123432232',
    '122345642232101234321121',
    '233434431121012332110111',
    '123322321110123221101221',
    '112211210101232111012321',
    '011110110012342101123432',
    '101101101123453211234543',
    '110112212234564322345432',
    '121223323345443212334321',
    '232334322343221101223211',
    '111222110122110111112110'
  ], 24, 24);

  legacySprite('ice_deep1', icePal, [
    '111221011122321110112211',
    '122332101233432101123321',
    '233443210134543211234321',
    '123454321123654212343210',
    '112343210112443223321101',
    '011232101221332332210112',
    '101121012332223432101223',
    '110110123443124542112334',
    '221001234553235643223443',
    '122112345643344532123322',
    '112223444322333421012211',
    '011234322111222310111101',
    '101233210110112211221011',
    '112321101211011122332112',
    '223211012322101233443223',
    '132101123433212344554332',
    '121012234543223455654221',
    '010123345642123444432110',
    '101234444321012333221101',
    '112343322110112221110112',
    '223432110111223211011223',
    '123321101222334321122332',
    '112211012333443211233221',
    '011110111222221101122110'
  ], 24, 24);

  legacySprite('ice_rime0', icePal, [
    '....123..11........21...',
    '...12452.121......232...',
    '..123564211..12..13431..',
    '..12244320..1231.24542..',
    '...112321..12442123431..',
    '....0121..12355322221...',
    '.....01..12346542110....',
    '..12....1233443210......',
    '.1232..1232233210..12...',
    '.234421221112210..1232..',
    '..2354321001110..12443..',
    '..1245421..010..123542..',
    '...123321......1234431..',
    '....11221..12.1233221...',
    '.....011..1231232210....',
    '...12....1244222110.....',
    '..1232..123553210...12..',
    '..23431.23465320...1231.',
    '..1244212344321...12432.',
    '...12332223210...123431.',
    '....122211110...123321..',
    '....01110.00...122210...',
    '......00.......1110.....',
    '................00......'
  ], 24, 24);

  legacySprite('ice_rime1', icePal, [
    '.......1221......12.....',
    '......123431....1232....',
    '..11..234542...124431...',
    '.1231.135642..1235532...',
    '.23431124431..2346431...',
    '..2453223320..1344320...',
    '..134432221....23321....',
    '...12332110..1112210....',
    '....11210...1222110.....',
    '.....010...1234321..12..',
    '....12....12345431.1231.',
    '...1232..123465421.2342.',
    '..124431123444321..1343.',
    '..235542233322110..1232.',
    '..1346432221110.....121.',
    '...2343211100.......010.',
    '...1222100.....12.......',
    '....1110......1232......',
    '....00.......124431.....',
    '..12........1235532.....',
    '.1232......12345431.....',
    '.23431.....23443210.....',
    '..2332.....1232110......',
    '...110......1100........'
  ], 24, 24);

  legacySprite('snail', {
    o: '#1a120a', d: '#4f2c14', b: '#875024', l: '#b87a42',
    y: '#f2e8a4', s: '#d4c474', e: '#9cff6b'
  }, [
    '.......e.e',
    '..oooo..y.',
    '.odbbdo.y.',
    'odblbmdoy.',
    'odbdbldyyo',
    'odbbldyyyo',
    '.ooyyyyyo.',
    '..osssso..'
  ].map(r => r.replace(/m/g, 'd')), 8, 10);

  const GL_SHRINE_PAL = {
    o: '#0b0c10', d: '#363b42', s: '#5a626b', l: '#8b949e',
    g: '#73c987', f: '#b8ffd0', e: '#2d5c40',
    n: '#c99b5b', k: '#7a5426', b: '#d6c99e'
  };
  sprite('obj_gl_shrine_idle', GL_SHRINE_PAL, [
    '......oooo......', '.....osllso.....', '....oslsslso....', '....osgssgso....',
    '...osggssggso...', '...osdsggsdso...', '...osgsddsgso...', '...osggddggso...',
    '...osdsddsdso...', '...osgsddsgso...', '...osdsddsdso...', '...osooddooso...',
    '...osooddooso...', '..oosssddsssoo..', '.osllllssllllso.', '.oddddsddsddddo.',
    '.oooddddddddooo.', '..oooooooooooo..'
  ]);
  sprite('obj_gl_shrine_snail', GL_SHRINE_PAL, [
    '......oooo......', '.....osllso.....', '....osfssfso....', '....osfggfso....',
    '...osffggffso...', '...osgsffsgso...', '...osfgddgfso...', '...osffddffso...',
    '...osgsddsgso...', '...osfgddgfso...', '...osooddooso...', '....osoknnbdso..',
    '....osonkkbdso..', '..oosgsddsgsoo..', '.oslgflsslfglso.', '.odddgsddsgdddo.',
    '.oooddddddddooo.', '..oooooooooooo..'
  ]);
  sprite('obj_gl_shrine_awake', GL_SHRINE_PAL, [
    '......f..f......', '....f..gg..f....', '.....g.ff.g.....', '....o.gffg.o....',
    '...osogffgoso...', '...osdgffgdso...', '...osgffffgso...', '..f.osgffgso.f..',
    '...osdgffgdso...', '...osgffffgso...', '...osdgffgdso...', '...osgffffgso...',
    '..oosdgffgdsoo..', '..oslgffffglso..', '.osllggffggllso.', '.odddggggggdddo.',
    '.oooddddddddooo.', '..oooooooooooo..'
  ]);


  sprite('item_diamond', {
    o: '#0c1524', d: '#2b7ba8', c: '#5fd4f5', l: '#b8f4ff', w: '#ffffff', g: '#a8ffd0'
  }, [
    '................', '.......w........', '......ooo.......', '....oollloo.....',
    '...olwwlcllo....', '..olwlccclllo...', '..olccccccddo...', '..ooccccccdoo...',
    '...ooccccdoo....', '....ooccdoo.....', '.....ooddo......', '......odo.......',
    '.......o........', '................', '................', '................'
  ]);


  const GL_BOSS_PAL = {
    o: '#080a0d', k: '#1b2121', s: '#6d756e', b: '#b8bfa8', w: '#e6ebd8',
    e: '#296b45', g: '#6be08e', f: '#c8ffda', n: '#9e8452', m: '#5e4c2d'
  };
  const GL_BOSS_F0 = [
    '................................',
    '...............fg...............',
    '..............gffg..............',
    '.............egffge.............',
    '...........g........g...........',
    '.........g..f......f..g.........',
    '..........e..oooooo..e..........',
    '............owwwwwwo............',
    '...........owwwbbwwwo...........',
    '...........owfkbbkfwo...........',
    '...........owfgbbgfwo...........',
    '.....f....oowwbbbbwwoo....f.....',
    '......g...okosbobosoko...g......',
    '.........okksobobbokkko.........',
    '...ob....okskooooookkso....bo...',
    '.....w.oooookkkskkkgsooooow.....',
    '.....oowwwwwokooooksowwwwwo.....',
    '......ogbwgboonnnnokogbwgbo.....',
    '...g..owbbbwoonmmnokowbbbwo.g...',
    '....e.oobobokonmggokkobobo.e....',
    '......ooooookonnnnoksooooo......',
    '.ob..okkkgkkkkooooksekkksko..bo.',
    '..ow.okkskkekskkkkskkkgskko.wo..',
    '....okkoookksgoooookkksoooko....',
    '....okowwwoskowwwwwoksowwwoo....',
    '...oksogbgokkogbwgboskokbkoko...',
    '...oskobobokkowbbbwokkoboboko...',
    '..oskkkoooekksobobokkgkoookkso..',
    '..okkkkbwbkkskoooookkkbwbkksko..',
    '....oooooooooooooooooooooooo....',
    '.....e.g.e.g.e.g.e.g.e.g.e......',
    '................................'
  ];
  const GL_BOSS_F1 = [
    '..............g.................',
    '...............ffg..............',
    '.............gffg.g.............',
    '............egf..fge............',
    '........f..............f........',
    '.........gg..........gg.........',
    '.............oooooo.............',
    '............ogwwwwgo............',
    '...........owfwbbwfwo...........',
    '...........owkkbbkkwo...........',
    '....g......owfgbbgfwo......g....',
    '.....f....oowwbbbbwwoo....f.....',
    '..........okosbobosoeo..........',
    '.........okesobobbokkko.........',
    '...ob....okskooooookkso....bo...',
    '.....w.oooookkkekkkksooooow.....',
    '.....oowwwwwokooooksowwwwwo.....',
    '..f...ogbwgboonnnnoeogbwgbo..f..',
    '...g..owbbbwoonmmnokowbbbwo.g...',
    '......oobobogonmffokkobobo......',
    '......ooooookonnnnoksooooo......',
    '.ob..okkkskkkkooookskkkksko..bo.',
    '..ow.okkskkkkskkkkekkkkskko.wo..',
    '....okkoookkskoooookgksoooko....',
    '....okowwwogkowwwwwoksowwwoo....',
    '...oksokbkokkogbwgboskogbgoko...',
    '...oskobobokkowbbbwokkoboboko...',
    '..oskkkoookkksobobokkkkoookkso..',
    '..okkkkbwbkkskoooookkkbwbkksko..',
    '....oooooooooooooooooooooooo....',
    '......e.g.e.g.e.g.e.g.e.g.e.....',
    '................................'
  ];
  sprite('en_gravelord',  GL_BOSS_PAL, GL_BOSS_F0);
  sprite('en_gravelord0', GL_BOSS_PAL, GL_BOSS_F0);
  sprite('en_gravelord1', GL_BOSS_PAL, GL_BOSS_F1);


  // 1. Gravelord Arbalist (Hooded Skull Sniper)
  sprite('en_gl_arbalist', {
    o: '#090d0b', d: '#222b26', m: '#435449', w: '#e6ebd8',
    b: '#a6b39f', k: '#111714', g: '#6be08e', f: '#c8ffda'
  }, [
    '.....oooooo.....', '....oddddddo....', '...odwwwwwwdo...', '...odwgwwgwdo...',
    '...odwbbbbwdo...', '....obowwobo....', '..oooddddddooo..', '..owoddwwddowo..',
    '...odddwwdddo...', '..ogfmmmmmmfgo..', '..oommwffwmmoo..', '...oddd..dddo...',
    '...oww....wwo...', '...ooo....ooo...'
  ]);

  // 2. Gravelord Sludge (Asymmetric Protruding Femur + Sunken Skull Ooze)
  sprite('en_gl_sludge', {
    o: '#08120c', e: '#1f5c3a', g: '#3fa367', l: '#7be89c',
    f: '#c8ffda', w: '#e8edd8', b: '#a8b39e', k: '#0e1c14'
  }, [
    '..oo............', '.owwo..oooo.....', '..oowoolllloo...', '...ooolflllggo..',
    '..oolllgwwwwggo.', '.ollgggwkwkwggo.', '.olgglggwbwggglo', '.ogglgggoboggggo',
    'oolgbbggggggfggo', 'oogwbbgggeeggggo', 'ooggggggeeegggoo', '.ooeeeeeeeeeeoo.',
    '..oooooooooooo..'
  ]);

  // 3. Gravelord Tick-Drone (Skull-Carved Bone Bomb Arachnid, 2-frame)
  const GL_TICK_PAL = {
    o: '#090d0b', d: '#1f2924', m: '#47574c', w: '#e6ebd8',
    b: '#adb8a3', e: '#296b45', g: '#6be08e', f: '#c8ffda'
  };
  const GL_TICK_F0 = [
    '.....oooooo.....', '....owwwwwwo....', '.oo.owgwwgwo.oo.', 'ow.owfgoogfwo.wo',
    'o..oobwbbwboo..o', '.oo.odmddmdo.oo.', 'ow..oddddddo..wo', 'o..oodgddgdoo..o',
    '.oo.ofdoodfo.oo.', 'ow..ob.bb.bo..wo', 'o..o.o....o.o..o', '..ow........wo..',
    '..o..........o..', '................'
  ];
  const GL_TICK_F1 = [
    '.....oooooo.....', '....owwwwwwo....', '.oo.owgwwgwo.oo.', 'ow.owfgoogfwo.wo',
    'o..oobwbbwboo..o', '.oo.odmddmdo.oo.', 'ow..oddddddo..wo', 'o..oodgddgdoo..o',
    '.oo.ofdoodfo.oo.', 'ow..ob.bb.bo..wo', 'o..ooo....ooo..o', '..ow..owwo..wo..',
    '..o....oo....o..', '................'
  ];
  sprite('en_gl_tickdrone',  GL_TICK_PAL, GL_TICK_F0);
  sprite('en_gl_tickdrone0', GL_TICK_PAL, GL_TICK_F0);
  sprite('en_gl_tickdrone1', GL_TICK_PAL, GL_TICK_F1);
  // Crown Jewel (rare -11..-15 relic, max 10: +1 Max HP & +1 to any attack)
  sprite('item_crown_jewel', {
    o: '#12070c', g: '#e8b838', k: '#8c5c16', l: '#fff2a6',
    d: '#7a0d22', r: '#d91c3e', p: '#ff6685', w: '#ffffff'
  }, [
    '................', '......o..o......', '....o.oggo.o....', '...ogogllgogo...',
    '...ooorrrrooo...', '..oorwpprrrdoo..', '..orwppprrrddo..', '..orrprrrrrddo..',
    '..orrrrrrrdddo..', '...orrrrrdddo...', '....okrrddko....', '.....okddko.....',
    '......okko......', '.......oo.......', '................', '................'
  ]);

  // Crown-Sealed Staircase on Floor -10 (Locked vs Open)
  const CROWN_STAIRS_PAL = {
    o: '#0c0912', s: '#3a3545', h: '#615970', t: '#231e2b',
    k: '#784e18', g: '#e3b236', l: '#fff2a6', r: '#d9263e',
    v: '#4d1f73', w: '#ffdf78'
  };
  sprite('tile_crown_stairs_locked', CROWN_STAIRS_PAL, [
    'oossssssssssssoo', 'oshgggggggggghso', 'osgttoooooottgso', 'osttttttttttttso',
    'ostooooooooootso', 'osgkkkkkkkkkkgso', 'osggggrrrrggggso', 'osgllgrrrrgllgso',
    'osgkkkkkkkkkkgso', 'osttttttttttttso', 'ostooooooooootso', 'osttttttttttttso',
    'ostooooooooootso', 'osgkkkkkkkkkkgso', 'oshsssssssssshso', 'oooooooooooooooo'
  ]);
  sprite('tile_crown_stairs_open', CROWN_STAIRS_PAL, [
    'oossssssssssssoo', 'oshglgggggglghso', 'osgwwwwwwwwwwgso', 'osgkkkkkkkkkkgso',
    'osgwwwwwwwwwwgso', 'osgkkkkkkkkkkgso', 'osggggggggggggso', 'osgoooooooooogso',
    'osgkvvvvvvvvkgso', 'osgoooooooooogso', 'osgovvvvvvvvogso', 'osgoooooooooogso',
    'osgoooooooooogso', 'osglgggggggglgso', 'oshsssssssssshso', 'oooooooooooooooo'
  ]);

  // Sovereign Return Portal (Floor -15 clear -> Tavern Floor 0, 2-frame animated)
  const ROYAL_PORTAL_PAL = {
    o: '#0b0814', g: '#e8b838', k: '#8a5a18', l: '#fff4b0',
    p: '#7d3fe0', v: '#3c1678', c: '#9ee6ff', w: '#ffffff'
  };
  sprite('tile_royal_portal0', ROYAL_PORTAL_PAL, [
    '....oooooooo....', '..oogllggllgoo..', '.ogkvvvppvvvkgo.', '.okvvppccppvvko.',
    'ogvvppcwwcppvvgo', 'olvpcwwwwwwcpvlo', 'ogvpcwwccwwcpvgo', 'ogvppcwvvwcppvgo',
    'ogvppcvppvcppvgo', 'ogvvppvppvppvvgo', 'olvvvppkkppvvvlo', 'ogkvvvvkkvvvvkgo',
    '.okvvvkookvvvko.', '.ogkkkgoogkkkgo.', '..oogggoogggoo..', '....oooooooo....'
  ]);
  sprite('tile_royal_portal1', ROYAL_PORTAL_PAL, [
    '....oooooooo....', '..oogggllgggoo..', '.ogkppvvvvppkgo.', '.okppcvvvvcppko.',
    'ogppcwvvvvwcppgo', 'ogpcwwwvvwwwcpgo', 'olpcwwcvvcwwcplo', 'ogppcwvvvvwcppgo',
    'ogppcvvvvvvcppgo', 'ogvppvvppvvppvgo', 'ogvvppvkkvppvvgo', 'olkvvvvkkvvvvklo',
    '.okvvvkookvvvko.', '.ogkkkgoogkkkgo.', '..oogggoogggoo..', '....oooooooo....'
  ]);
  const TUNG_PAL = {o:'#1c0e08',l:'#c47239',m:'#9c4e20',d:'#6e3211',b:'#120a07',w:'#f4eee6',r:'#6e1019',c:'#8f1b26',y:'#ffe6a8'};
  sprite('tung0', TUNG_PAL, [
    '....oooooooo....', '...ollllllllo...', '..omlmmmmmmlmo..', '..ommmmmmmmmmo..',
    '..obbmllllmbbo..', '..owwmdllmdwwo..', '..owbmdllmdbwo..', '..owwmdllmdwwo..',
    '..omddllllddmo..', '..ommrccccrmmo..', '.oommdrrrrdmmoo.', 'om.ommmmmmmmo.mo',
    'oo.omdmmmmmdo.oo', '...oodmmmmdoo...', '....omd..dmo....', '....omd..dmo....',
    '...oomo..omoo...', '...ooo....ooo...'
  ]);
  sprite('tung1', TUNG_PAL, [
    '................', '....oooooooo....', '...ollllllllo...', '..omlmmmmmmlmo..',
    '..ommmmmmmmmmo..', '..obbmllllmbbo..', '..owwmdllmdwwo..', '..owbmdllmdbwo..',
    '..owwmdllmdwwo..', '..omddllllddmo..', '..ommrccccrmmo..', '.oommdrrrrdmmoo.',
    'om.ommmmmmmmo.mo', 'oo.omdmmmmmdo.oo', '...oodmmmmdoo...', '...omdo..odmo...',
    '..oomoo..oomoo..', '..oooo....oooo..'
  ]);
  sprite('tung_bonk', TUNG_PAL, [
    '....oooooooo....', '...ollllllllo...', '..omlmmmmmmlmo..', '..ommmmmmmmmmo..',
    '..obbmllllmbbo..', '..owwmdllmdwwo..', '..owbmdllmdbwo..', '..owwmdllmdwwo..',
    '..omddllllddmoo.', '..ommrccccrmmlyo', '.oommdrrrrdmolyo', 'om.ommmmmmmmolmo',
    'oo.omdmmmmmdoomo', '...oodmmmmdoo.oo', '....omd..dmo....', '....omd..dmo....',
    '...oomo..omoo...', '...ooo....ooo...'
  ]);
  sprite('prop_sahur_crate', {o:'#170f0a',l:'#c4925a',b:'#966132',d:'#633c1b',n:'#383036'}, [
    '................', '..oooooooooooo..', '.ollllllllllllo.', '.olnbbbbbbbbnlo.',
    '.olblldddddbblo.', '.olbbllbbbbdblo.', '.olbdddlddbdblo.', '.olbbbbbllbdblo.',
    '.olbddddblllblo.', '.olnbbbbbbbbnlo.', '.oddddddddddddo.', '..oooooooooooo..'
  ]);

}
