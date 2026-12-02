import type { Language } from './types'

export const ui = {
  en: {
    panel: {updateLabel:'Application update', updateAvailable:'A new version of Monopoly is available. Your game will not be interrupted.', reloadToUpdate:'Reload to update', updateSaveFailed:'The current game could not be saved. The update was not applied.', updateFailed:'The update could not be applied. Your saved game is still available.', 
 manageProperties:'Manage properties', houseSupply:'Bank house supply', hotelSupply:'Bank hotel supply', currentOffer:'Current offer', leadingBidder:'Leading bidder', currentParticipant:'Current participant', nextParticipant:'Next participant', availableCash:'Available cash', currentObligation:'current obligation', noBids:'No bids yet', auctionComplete:'Auction complete', listedPrice:'Listed price', mortgageRetained:'Mortgage retained on transfer. Winner must immediately pay {amount} interest to the bank.', noMortgage:'No mortgage on this property.', auctionNoActions:'The auction has no remaining bidder actions.', participantsStatus:'Participants and status', withdrawn:'Withdrawn', leading:'Leading', inAuction:'In auction',
 paymentRequired:'Payment required', nextPlayerAction:'Next player required to act:', resolvePayment:'must resolve the outstanding payment now.', interruptedTurn:'Interrupted turn:', resumesAfterQueue:'— play resumes after the full queue is resolved.', debtor:'Debtor:', creditor:'Creditor:', outstandingAmount:'Outstanding amount:', paymentQueue:'Ordered remaining payment queue', debtActions:'Debt resolution actions',
 confirmBankruptcy:'Confirm bankruptcy', declareBankruptcy:'Declare bankruptcy…', tradePassDevice:'Trade offer — pass the device', giveDeviceTo:'Give the device to', recipientFallback:'the recipient', reviewBothSides:'Review both sides before responding.', gives:'gives', receives:'gives', tradeDescription:'Trade properties, cash and Get Out of Jail Free cards with another player.', tradeWith:'Trade with', choosePlayer:'Choose a player', youGive:'You give', youReceive:'You receive', properties:'Properties', jailFreeCards:'Jail Free cards', cashRequested:'Cash requested', propertiesRequested:'Properties requested', jailFreeRequested:'Jail Free cards requested',
 tradeRestriction:'A colour group containing buildings cannot be traded. Mortgaged properties remain mortgaged and trigger 10% interest for the new owner.', availableActions:'Available actions', payBail:'Pay bail', useJailCard:'Use Get Out of Jail Free card', rollDoubles:'Roll for doubles', rollAgain:'Roll again', rollDice:'Roll dice', buyProperty:'Buy property', pass:'Pass', endTurn:'End turn', noProperties:'No purchasable properties owned.', unmortgage:'Unmortgage', buildHouse:'Build house', buildHotel:'Build hotel', sellBuilding:'Sell building', notEnoughCash:'Not enough cash', buildingCannotSell:'This building cannot be sold in the current debt state', unmortgageDebt:'Unmortgaging is not allowed in the current debt state', auctionOfferLabel:'Your offer (minimum {minimum}; maximum {maximum})', raiseOffer:'Raise offer', dropOut:'Drop out', passDevice:'Pass the device to {player} before choosing an action.',
 bankAuction:'Bankruptcy property auction', propertyAuction:'Property auction', bankAuctionLabel:'Bank auction', finalProperty:'— final property in this queue', moreAuctionProperties:'— more properties will be auctioned after this one', next:'Next', remainingQueue:'Remaining payment queue', settleDebt:'Settle debt — {amount}', bankruptcyToBank:'Declare bankruptcy to the bank? Your properties will be released and you will leave the game.', bankruptcyToPlayer:'Declare bankruptcy to {player}? Your remaining cash, properties and Get Out of Jail Free cards will be transferred to them, and you will leave the game.', cannotUndo:'This cannot be undone.', mortgage:'Mortgage'
},    saveDamaged: 'The saved game is damaged. Start a new game to continue.', saveIncompatible: 'This saved game was created by an incompatible version. Start a new game to continue.', saveUnavailable: 'Saved games are unavailable in this browser. You can still start a new game.', savedGameFound: 'Saved game found', savedGameQuestion: 'Would you like to continue your previous game or start a new one?', resumeGame: 'Resume game',
    setupTitle: 'New game', players: 'Players', playerName: 'Player {number} name', startGame: 'Start game',
    boardLabel: 'Monopoly board with 40 spaces arranged clockwise', boardStatus: 'Game status and controls',
    propertyDetails: 'Property details', closeDetails: 'Close property details', propertyDescription: 'Details about this property, its rent, owner and mortgage.',
    purchasePrice: 'Purchase price', owner: 'Owner', noOwner: 'None (available)', mortgageValue: 'Mortgage value',
    status: 'Status', mortgaged: 'Mortgaged', notMortgaged: 'Not mortgaged', currentRent: 'Current rent',
    rentTable: 'Rent table', level: 'Level', rent: 'Rent', noRentTable: 'No rent table is available for this street.',
    railroadCount: 'Number of railroads', utilityCount: 'Number of utilities', diceMultiplier: 'Dice roll multiplier',
    rentDependsDice: 'Depends on dice roll', utilityHint: 'Rent is calculated after rolling the dice; the multiplier depends on how many utilities the owner has.',
    railroadHint: 'Rent depends on how many railroads the owner has.',
    monopolyHint: 'An owner of the complete color group collects double rent for an unimproved street.',
    houseCost: 'House building cost', pay: 'Pay', ownerLabel: 'Owner: {owner}', ownedBy: 'Owned by {owner}',
    spaceLabel: 'Space {number} of 40: {name}{owner}{building}{mortgage}', buildingHouse: '{count} {building}',
    hotel: 'Hotel', house: 'house', houses: 'houses', inJail: 'in Jail', playerToken: "{player}'s token, player {number}",
    showDetails: 'Show details: {name}', propertyRentLevels: ['Unimproved', '1 house', '2 houses', '3 houses', '4 houses', 'Hotel'],
    cards: {
      chance: [
        'Advance to GO. Collect $200.', 'Advance to Illinois Avenue.', 'Advance to St. Charles Place.',
        'Advance to the nearest Utility.', 'Advance to the nearest Railroad. Pay the owner twice the rent.',
        'Advance to the nearest Railroad. Pay the owner twice the rent.', 'Bank pays you a dividend of $50.',
        'Get Out of Jail Free.', 'Go back 3 spaces.', 'Go to Jail. Do not pass GO, do not collect $200.',
        'Speeding fine. Pay $15.', 'Take a trip to Reading Railroad.', 'Take a walk on the Boardwalk.',
        'You have been elected Chairman of the Board. Pay each player $50.',
        'Your building loan matures. Collect $150.',
        'Make general repairs on all your property: Pay $25 per house and $100 per hotel.',
      ],
      communityChest: [
        'Advance to GO. Collect $200.', 'Bank error in your favour. Collect $200.', "Doctor's fee. Pay $50.",
        'From sale of stock you get $50.', 'Get Out of Jail Free.',
        'Go to Jail. Do not pass GO, do not collect $200.', 'Holiday fund matures. Collect $100.',
        'Income tax refund. Collect $20.', 'It is your birthday. Collect $10 from every player.',
        'Life insurance matures. Collect $100.', 'Hospital fees. Pay $100.', 'School fees. Pay $50.',
        'Receive $25 consultancy fee.', 'You have won second prize in a beauty contest. Collect $10.',
        'You inherit $100.', 'You are assessed for street repairs: Pay $40 per house and $115 per hotel.',
      ],
    },
  },
  pl: {
    panel: {updateLabel:'Aktualizacja aplikacji', updateAvailable:'Dostępna jest nowa wersja Monopoly. Gra nie zostanie przerwana.', reloadToUpdate:'Odśwież, aby zaktualizować', updateSaveFailed:'Nie udało się zapisać bieżącej gry. Aktualizacja nie została zastosowana.', updateFailed:'Nie udało się zastosować aktualizacji. Zapisana gra jest nadal dostępna.', 
 manageProperties:'Zarządzaj nieruchomościami', houseSupply:'Domy dostępne w banku', hotelSupply:'Hotele dostępne w banku', currentOffer:'Aktualna oferta', leadingBidder:'Prowadzący licytację', currentParticipant:'Aktualny uczestnik', nextParticipant:'Następny uczestnik', availableCash:'Dostępna gotówka', currentObligation:'bieżące zobowiązanie', noBids:'Brak ofert', auctionComplete:'Aukcja zakończona', listedPrice:'Cena wywoławcza', mortgageRetained:'Hipoteka pozostaje po przeniesieniu. Zwycięzca musi natychmiast zapłacić bankowi {amount} odsetek.', noMortgage:'Ta nieruchomość nie jest obciążona hipoteką.', auctionNoActions:'Nie ma już żadnych działań uczestników aukcji.', participantsStatus:'Uczestnicy i status', withdrawn:'Wycofany', leading:'Prowadzi', inAuction:'Licytuje',
 paymentRequired:'Wymagana płatność', nextPlayerAction:'Następny gracz do wykonania ruchu:', resolvePayment:'musi teraz uregulować należność.', interruptedTurn:'Przerwana tura:', resumesAfterQueue:'— gra będzie kontynuowana po rozliczeniu całej kolejki.', debtor:'Dłużnik:', creditor:'Wierzyciel:', outstandingAmount:'Pozostała kwota:', paymentQueue:'Kolejka pozostałych płatności', debtActions:'Działania związane z długiem',
 confirmBankruptcy:'Potwierdź bankructwo', declareBankruptcy:'Ogłoś bankructwo…', tradePassDevice:'Oferta wymiany — przekaż urządzenie', giveDeviceTo:'Przekaż urządzenie graczowi', recipientFallback:'odbiorcy', reviewBothSides:'Przed podjęciem decyzji sprawdź obie strony oferty.', gives:'przekazuje', receives:'przekazuje', tradeDescription:'Wymieniaj nieruchomości, gotówkę i karty „Wyjdź z więzienia” z innym graczem.', tradeWith:'Wymiana z graczem', choosePlayer:'Wybierz gracza', youGive:'Oferujesz', youReceive:'Otrzymujesz', properties:'Nieruchomości', jailFreeCards:'Karty „Wyjdź z więzienia”', cashRequested:'Żądana gotówka', propertiesRequested:'Żądane nieruchomości', jailFreeRequested:'Żądane karty „Wyjdź z więzienia”',
 tradeRestriction:'Nie można wymieniać grupy kolorystycznej z budynkami. Obciążone hipoteką nieruchomości pozostają obciążone, a nowy właściciel płaci 10% odsetek.', availableActions:'Dostępne działania', payBail:'Zapłać kaucję', useJailCard:'Użyj karty „Wyjdź z więzienia”', rollDoubles:'Rzuć dublet', rollAgain:'Rzuć ponownie', rollDice:'Rzuć kośćmi', buyProperty:'Kup nieruchomość', pass:'Pas', endTurn:'Zakończ turę', noProperties:'Brak posiadanych nieruchomości na sprzedaż.', unmortgage:'Wykup z hipoteki', buildHouse:'Zbuduj dom', buildHotel:'Zbuduj hotel', sellBuilding:'Sprzedaj budynek', notEnoughCash:'Niewystarczająca ilość gotówki', buildingCannotSell:'Nie można sprzedać tego budynku w obecnym stanie zadłużenia', unmortgageDebt:'Nie można wykupić hipoteki przy obecnym zadłużeniu', auctionOfferLabel:'Twoja oferta (minimum {minimum}; maksimum {maximum})', raiseOffer:'Podbij ofertę', dropOut:'Wycofaj się', passDevice:'Przekaż urządzenie graczowi {player} przed wyborem działania.',
 bankAuction:'Aukcja nieruchomości po bankructwie', propertyAuction:'Aukcja nieruchomości', bankAuctionLabel:'Aukcja bankowa', finalProperty:'— ostatnia nieruchomość w kolejce', moreAuctionProperties:'— po tej aukcji będą licytowane kolejne nieruchomości', next:'Następny', remainingQueue:'Kolejka pozostałych płatności', settleDebt:'Spłać dług — {amount}', bankruptcyToBank:'Ogłosić bankructwo wobec banku? Twoje nieruchomości zostaną zwolnione, a Ty opuścisz grę.', bankruptcyToPlayer:'Ogłosić bankructwo wobec gracza {player}? Pozostała gotówka, nieruchomości i karty „Wyjdź z więzienia” zostaną mu przekazane, a Ty opuścisz grę.', cannotUndo:'Tej operacji nie można cofnąć.', mortgage:'Zastaw'
},    saveDamaged: 'Zapisana gra jest uszkodzona. Rozpocznij nową grę, aby kontynuować.', saveIncompatible: 'Zapisana gra pochodzi z niezgodnej wersji. Rozpocznij nową grę, aby kontynuować.', saveUnavailable: 'Zapisy gier są niedostępne w tej przeglądarce. Nadal możesz rozpocząć nową grę.', savedGameFound: 'Znaleziono zapisaną grę', savedGameQuestion: 'Czy chcesz kontynuować poprzednią grę, czy rozpocząć nową?', resumeGame: 'Wznów grę',
    setupTitle: 'Nowa gra', players: 'Liczba graczy', playerName: 'Imię gracza {number}', startGame: 'Rozpocznij grę',
    boardLabel: 'Plansza Monopoly z 40 polami ułożonymi zgodnie z ruchem wskazówek zegara', boardStatus: 'Stan gry i sterowanie',
    propertyDetails: 'Szczegóły nieruchomości', closeDetails: 'Zamknij szczegóły nieruchomości', propertyDescription: 'Informacje o nieruchomości, czynszu, właścicielu i hipotece.',
    purchasePrice: 'Cena zakupu', owner: 'Właściciel', noOwner: 'Brak (pole dostępne)', mortgageValue: 'Wartość hipoteki',
    status: 'Status', mortgaged: 'Obciążona hipoteką', notMortgaged: 'Bez hipoteki', currentRent: 'Aktualny czynsz',
    rentTable: 'Tabela czynszów', level: 'Poziom', rent: 'Czynsz', noRentTable: 'Brak tabeli czynszów dla tej ulicy.',
    railroadCount: 'Liczba dworców', utilityCount: 'Liczba przedsiębiorstw', diceMultiplier: 'Mnożnik rzutu kośćmi',
    rentDependsDice: 'Zależny od rzutu kośćmi', utilityHint: 'Czynsz jest obliczany po rzucie kośćmi; mnożnik zależy od liczby przedsiębiorstw właściciela.',
    railroadHint: 'Czynsz zależy od liczby dworców należących do właściciela.',
    monopolyHint: 'Właściciel kompletnej grupy kolorystycznej pobiera podwójny czynsz za ulicę bez zabudowy.',
    houseCost: 'Koszt budowy domu', pay: 'Zapłać', ownerLabel: 'Właściciel: {owner}', ownedBy: 'Właściciel: {owner}',
    spaceLabel: 'Pole {number} z 40: {name}{owner}{building}{mortgage}', buildingHouse: '{count} {building}',
    hotel: 'Hotel', house: 'dom', houses: 'domy', inJail: 'w więzieniu', playerToken: 'Pionek gracza {player}, numer {number}',
    showDetails: 'Pokaż szczegóły: {name}', propertyRentLevels: ['Bez zabudowy', '1 dom', '2 domy', '3 domy', '4 domy', 'Hotel'],
    cards: {
      chance: [
        'Przejdź na START. Pobierz $200.', 'Przejdź na Aleję Illinois.', 'Przejdź na Plac św. Karola.',
        'Przejdź do najbliższego przedsiębiorstwa użyteczności publicznej.',
        'Przejdź na najbliższy dworzec. Zapłać właścicielowi podwójny czynsz.',
        'Przejdź na najbliższy dworzec. Zapłać właścicielowi podwójny czynsz.',
        'Bank wypłaca Ci dywidendę w wysokości $50.', 'Wyjdź z więzienia za darmo.',
        'Cofnij się o 3 pola.', 'Idź do więzienia. Nie przechodź przez START i nie pobieraj $200.',
        'Mandat za przekroczenie prędkości. Zapłać $15.', 'Wybierz się na dworzec Reading.',
        'Wybierz się na deptak Boardwalk.', 'Wybrano Cię na przewodniczącego zarządu. Zapłać każdemu graczowi $50.',
        'Zapadł termin spłaty pożyczki budowlanej. Pobierz $150.',
        'Przeprowadź remont wszystkich swoich nieruchomości: zapłać $25 za każdy dom i $100 za każdy hotel.',
      ],
      communityChest: [
        'Przejdź na START. Pobierz $200.', 'Pomyłka banku na Twoją korzyść. Pobierz $200.',
        'Opłata lekarska. Zapłać $50.', 'Ze sprzedaży akcji otrzymujesz $50.', 'Wyjdź z więzienia za darmo.',
        'Idź do więzienia. Nie przechodź przez START i nie pobieraj $200.', 'Zapada termin wypłaty funduszu wakacyjnego. Pobierz $100.',
        'Zwrot podatku dochodowego. Pobierz $20.', 'Masz urodziny. Pobierz $10 od każdego gracza.',
        'Wypłata z ubezpieczenia na życie. Pobierz $100.', 'Opłaty szpitalne. Zapłać $100.',
        'Opłaty szkolne. Zapłać $50.', 'Otrzymujesz $25 za konsultację.',
        'Zdobywasz drugą nagrodę w konkursie piękności. Pobierz $10.', 'Otrzymujesz spadek w wysokości $100.',
        'Opłata za remont ulic: zapłać $40 za każdy dom i $115 za każdy hotel.',
      ],
    },
  },
  es: {
    panel: {updateLabel:'Actualización de la aplicación', updateAvailable:'Hay una nueva versión de Monopoly disponible. La partida no se interrumpirá.', reloadToUpdate:'Recargar para actualizar', updateSaveFailed:'No se pudo guardar la partida actual. No se aplicó la actualización.', updateFailed:'No se pudo aplicar la actualización. La partida guardada sigue disponible.', 
 manageProperties:'Gestionar propiedades', houseSupply:'Casas disponibles en el banco', hotelSupply:'Hoteles disponibles en el banco', currentOffer:'Oferta actual', leadingBidder:'Líder de la puja', currentParticipant:'Participante actual', nextParticipant:'Siguiente participante', availableCash:'Efectivo disponible', currentObligation:'obligación actual', noBids:'Aún no hay pujas', auctionComplete:'Subasta finalizada', listedPrice:'Precio anunciado', mortgageRetained:'La hipoteca se mantiene tras la transferencia. El ganador debe pagar inmediatamente {amount} de intereses al banco.', noMortgage:'Esta propiedad no tiene hipoteca.', auctionNoActions:'La subasta no tiene más acciones pendientes de los participantes.', participantsStatus:'Participantes y estado', withdrawn:'Retirado', leading:'Líder', inAuction:'En la subasta',
 paymentRequired:'Pago requerido', nextPlayerAction:'Siguiente jugador que debe actuar:', resolvePayment:'debe resolver ahora el pago pendiente.', interruptedTurn:'Turno interrumpido:', resumesAfterQueue:'— la partida continúa cuando se resuelva toda la cola.', debtor:'Deudor:', creditor:'Acreedor:', outstandingAmount:'Importe pendiente:', paymentQueue:'Cola ordenada de pagos pendientes', debtActions:'Acciones para resolver la deuda',
 confirmBankruptcy:'Confirmar bancarrota', declareBankruptcy:'Declarar bancarrota…', tradePassDevice:'Oferta de intercambio — pasa el dispositivo', giveDeviceTo:'Entrega el dispositivo a', recipientFallback:'la otra persona', reviewBothSides:'Revisa ambas partes antes de responder.', gives:'entrega', receives:'entrega', tradeDescription:'Intercambia propiedades, efectivo y tarjetas para salir de la cárcel con otro jugador.', tradeWith:'Intercambiar con', choosePlayer:'Elige un jugador', youGive:'Tú entregas', youReceive:'Tú recibes', properties:'Propiedades', jailFreeCards:'Tarjetas para salir de la cárcel', cashRequested:'Efectivo solicitado', propertiesRequested:'Propiedades solicitadas', jailFreeRequested:'Tarjetas solicitadas para salir de la cárcel',
 tradeRestriction:'No se puede intercambiar un grupo de color que tenga edificios. Las propiedades hipotecadas siguen hipotecadas y generan un 10% de intereses para el nuevo propietario.', availableActions:'Acciones disponibles', payBail:'Pagar la fianza', useJailCard:'Usar tarjeta para salir de la cárcel', rollDoubles:'Tirar dobles', rollAgain:'Volver a tirar', rollDice:'Tirar los dados', buyProperty:'Comprar propiedad', pass:'Pasar', endTurn:'Terminar turno', noProperties:'No tienes propiedades disponibles para comprar.', unmortgage:'Levantar hipoteca', buildHouse:'Construir casa', buildHotel:'Construir hotel', sellBuilding:'Vender edificio', notEnoughCash:'No hay suficiente efectivo', buildingCannotSell:'No se puede vender este edificio mientras exista esta deuda', unmortgageDebt:'No se puede levantar la hipoteca mientras exista esta deuda', auctionOfferLabel:'Tu oferta (mínimo {minimum}; máximo {maximum})', raiseOffer:'Aumentar oferta', dropOut:'Retirarse', passDevice:'Pasa el dispositivo a {player} antes de elegir una acción.',
 bankAuction:'Subasta de propiedades por bancarrota', propertyAuction:'Subasta de propiedades', bankAuctionLabel:'Subasta del banco', finalProperty:'— última propiedad de esta cola', moreAuctionProperties:'— se subastarán más propiedades después de esta', next:'Siguiente', remainingQueue:'Cola de pagos pendientes', settleDebt:'Saldar deuda — {amount}', bankruptcyToBank:'¿Declarar bancarrota ante el banco? Tus propiedades quedarán libres y abandonarás la partida.', bankruptcyToPlayer:'¿Declarar bancarrota ante {player}? Tu efectivo, propiedades y tarjetas para salir de la cárcel se transferirán a esa persona y abandonarás la partida.', cannotUndo:'Esta acción no se puede deshacer.', mortgage:'Hipotecar'
},    saveDamaged: 'La partida guardada está dañada. Inicia una nueva partida para continuar.', saveIncompatible: 'Esta partida se creó con una versión incompatible. Inicia una nueva partida para continuar.', saveUnavailable: 'Las partidas guardadas no están disponibles en este navegador. Aun así, puedes iniciar una nueva partida.', savedGameFound: 'Partida guardada encontrada', savedGameQuestion: '¿Quieres continuar la partida anterior o iniciar una nueva?', resumeGame: 'Reanudar partida',
    setupTitle: 'Nueva partida', players: 'Número de jugadores', playerName: 'Nombre del jugador {number}', startGame: 'Iniciar partida',
    boardLabel: 'Tablero de Monopoly con 40 casillas en sentido horario', boardStatus: 'Estado y controles de la partida',
    propertyDetails: 'Detalles de la propiedad', closeDetails: 'Cerrar detalles de la propiedad', propertyDescription: 'Detalles de la propiedad, su alquiler, propietario e hipoteca.',
    purchasePrice: 'Precio de compra', owner: 'Propietario', noOwner: 'Ninguno (disponible)', mortgageValue: 'Valor de la hipoteca',
    status: 'Estado', mortgaged: 'Hipotecada', notMortgaged: 'Sin hipoteca', currentRent: 'Alquiler actual',
    rentTable: 'Tabla de alquileres', level: 'Nivel', rent: 'Alquiler', noRentTable: 'No hay una tabla de alquileres disponible para esta calle.',
    railroadCount: 'Número de estaciones', utilityCount: 'Número de servicios', diceMultiplier: 'Multiplicador de la tirada',
    rentDependsDice: 'Depende de la tirada de dados', utilityHint: 'El alquiler se calcula tras tirar los dados; el multiplicador depende del número de servicios del propietario.',
    railroadHint: 'El alquiler depende del número de estaciones que tenga el propietario.',
    monopolyHint: 'El propietario de un grupo de color completo cobra el doble de alquiler por una calle sin construir.',
    houseCost: 'Coste de construcción de una casa', pay: 'Pagar', ownerLabel: 'Propietario: {owner}', ownedBy: 'Propiedad de {owner}',
    spaceLabel: 'Casilla {number} de 40: {name}{owner}{building}{mortgage}', buildingHouse: '{count} {building}',
    hotel: 'Hotel', house: 'casa', houses: 'casas', inJail: 'en la cárcel', playerToken: 'Ficha de {player}, jugador {number}',
    showDetails: 'Mostrar detalles: {name}', propertyRentLevels: ['Sin construir', '1 casa', '2 casas', '3 casas', '4 casas', 'Hotel'],
    cards: {
      chance: [
        'Avanza hasta la SALIDA. Cobra $200.', 'Avanza hasta Avenida Illinois.', 'Avanza hasta Plaza de San Carlos.',
        'Avanza hasta el servicio más cercano.', 'Avanza hasta la estación más cercana. Paga al propietario el doble del alquiler.',
        'Avanza hasta la estación más cercana. Paga al propietario el doble del alquiler.',
        'El banco te paga un dividendo de $50.', 'Sal de la cárcel gratis.', 'Retrocede 3 casillas.',
        'Ve a la cárcel. No pases por la SALIDA ni cobres $200.', 'Multa por exceso de velocidad. Paga $15.',
        'Haz un viaje a la estación Reading.', 'Da un paseo por el Paseo Marítimo.',
        'Has sido elegido presidente de la junta. Paga $50 a cada jugador.',
        'Vence tu préstamo de construcción. Cobra $150.',
        'Haz reparaciones generales en todas tus propiedades: paga $25 por cada casa y $100 por cada hotel.',
      ],
      communityChest: [
        'Avanza hasta la SALIDA. Cobra $200.', 'Error bancario a tu favor. Cobra $200.', 'Honorarios médicos. Paga $50.',
        'Obtienes $50 por la venta de acciones.', 'Sal de la cárcel gratis.',
        'Ve a la cárcel. No pases por la SALIDA ni cobres $200.', 'Vence tu fondo de vacaciones. Cobra $100.',
        'Devolución del impuesto sobre la renta. Cobra $20.', 'Es tu cumpleaños. Cobra $10 de cada jugador.',
        'Vence tu seguro de vida. Cobra $100.', 'Gastos hospitalarios. Paga $100.', 'Gastos escolares. Paga $50.',
        'Recibes $25 por servicios de consultoría.', 'Has ganado el segundo premio en un concurso de belleza. Cobra $10.',
        'Heredas $100.', 'Se te cobran reparaciones de calles: paga $40 por cada casa y $115 por cada hotel.',
      ],
    },
  },
} as const satisfies Record<Language, {
  setupTitle: string; players: string; playerName: string; startGame: string;
  boardLabel: string; boardStatus: string; propertyDetails: string; closeDetails: string; propertyDescription: string;
  purchasePrice: string; owner: string; noOwner: string; mortgageValue: string; status: string; mortgaged: string;
  notMortgaged: string; currentRent: string; rentTable: string; level: string; rent: string; noRentTable: string;
  railroadCount: string; utilityCount: string; diceMultiplier: string; rentDependsDice: string; utilityHint: string;
  railroadHint: string; monopolyHint: string; houseCost: string; pay: string; ownerLabel: string; ownedBy: string;
  spaceLabel: string; buildingHouse: string; hotel: string; house: string; houses: string; inJail: string;
  playerToken: string; showDetails: string; propertyRentLevels: readonly string[];
  saveDamaged: string; saveIncompatible: string; saveUnavailable: string; savedGameFound: string; savedGameQuestion: string; resumeGame: string;
  panel: Record<string, string>;
  cards: { chance: readonly string[]; communityChest: readonly string[] };
}>

export function getUi(language: Language) {
  return ui[language] ?? ui.en
}

export function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g, (_, key: string) => String(values[key] ?? ''))
}
