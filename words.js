const pack = (lang, rows) => rows.map(([answer, question, category, difficulty]) => ({ lang, answer, question, category, difficulty }));
module.exports = [
 ...pack('az', [['DƏNİZ','Sahili olan böyük duzlu su hövzəsi','Təbiət',1],['KİTABXANA','Kitabların saxlanıb oxunduğu yer','Mədəniyyət',1],['KAMANÇA','Muğam üçlüyündə yaylı alət','Musiqi',2],['ZƏFƏRAN','Çiçəkdən yığılan bahalı ədviyyat','Mətbəx',2],['PƏHLƏVA','Novruz süfrəsinin qatlı şirniyyatı','Mətbəx',1],['ULDUZ','Gecə səmasında parlayan göy cismi','Kosmos',1]]),
 ...pack('ru', [['МАЯК','Башня, указывающая путь кораблям','Море',1],['КОМПАС','Прибор, показывающий на север','Путешествия',1],['БИБЛИОТЕКА','Место, где берут книги','Культура',1],['ВУЛКАН','Гора, извергающая лаву','Природа',1],['САМОВАР','Сосуд для кипячения воды к чаю','Быт',2],['ТЕЛЕСКОП','Прибор для наблюдения за звёздами','Космос',2]]),
 ...pack('en', [['LIGHTHOUSE','A tower that guides ships','Sea',1],['COMPASS','It points north','Travel',1],['VOLCANO','A mountain that erupts','Nature',1],['TELESCOPE','Used to watch distant stars','Space',2],['SAFFRON','A costly spice from a flower','Food',2],['LIBRARY','A place to borrow books','Culture',1]])
];
