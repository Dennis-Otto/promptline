---
description: "The orders of a small workshop in Promptline: who wants what by when, which file really ran on the X1, the O1 or the C1 with which values, and making it again."
---

# Orders

*Orders…* in the menu keeps what a small workshop has to make: who wants it, by when, for how much, and where its project is. For each order it also keeps which file really ran on the machine, with the values of each layer, so that the same coaster comes out the same next year. *Lay Out a List on Plates…* right below it in the menu is something else: it lays a table of names or quantities out on plates.

It is a book of orders, not accounting. It writes no invoices and says nothing about taxes; the quote as a PDF is [a sheet of its own](xtool-devices.md#a-quote-for-a-job).

## A new order

*New Order* takes the drawing that is open: its name as the title, a small picture of it, and the price where [your rates](xtool-devices.md#a-quote-for-a-job) give one. You add the rest as far as you know it: the customer, how to reach them, the day it is due, the number of pieces, a note. Only the title has to be there. A project without a file is saved first, so that the order finds it again.

An order goes through five states: *Enquiry*, *Approved*, *In production*, *Done* and *Handed over*. *Paid* is a tick of its own, since some pay before and some after. An order in the first two goes to *In production* by itself once you say that a file of it ran.

The list shows what is late in red on top, then what is due soon, then what has no day. Filter it by state or by *Not paid*, search it for a number, a name, a customer or a word of the note, and open the project of an order with the button at its row. *Save as CSV…* writes all orders as a table for a spreadsheet, with the customers and how to reach them.

While a project of an order is open, the bar at the bottom of the window shows the order with its number, its state and when it is due. A click on it opens the order.

## From the enquiry to the parcel

An open order leads on to the other parts of Promptline, each of which opens its project first:

- *Preview to Approve…* makes [the page that your customer approves](3d.md#a-page-for-the-customer-to-approve), with the title, the customer, the pieces, the price and the day of the order on it already. Once they said yes, set the order to *Approved*.
- *Product Picture…* makes [the picture for your shop](3d.md#product-pictures).
- *Done* as its state offers to [book what it took out of your stock](editor.md#your-stock): one blank for each piece, or a sheet for each plate as often as you said that it ran. Look at the numbers and press *Book Out*. The booking carries the number of the order, by which Promptline doesn't offer it twice. Without a stock, or where the stock has none of it, nothing is asked.

## Which file really ran

Each time you open a plate of the project in xTool Studio, or save files for it, the order notes the file: the plate, the device, the time, the material and the values of each layer, and a hash by which it knows the file again. Right after it, a small bar below the canvas asks whether it ran. *That Ran* is the one click that matters: from then on, you know which of *Box*, *Box (2)* and *Box (3)* it was.

*Do It Again* opens the project and exactly the file that ran, and shows its values. It says honestly where something is different now:

- **The file was changed** since it ran, such as in xTool Studio: Promptline asks before it opens it and shows the values that it ran with.
- **The file is gone:** the values that it ran with are still in the order. Send the plate to xTool Studio again.
- **The drawing has changed:** the file still has the design as it ran, and Promptline says that the project differs from it.

What you change in xTool Studio counts once you save it there: when you say that the file ran, Promptline reads the file again and keeps the values that are in it. A change that you never saved in xTool Studio stays unknown to Promptline.

## How it came out

Once a file ran, a small sheet asks how it came out, in words with a click, and suggests what to try next time ([Results](results.md)). *How Did It Come Out?…* at the file opens it later.

## On your other computer

Once you share your library through a folder, under *On several computers* in the settings, the orders come along by themselves. An order notes where its project and its files lie from that folder on, so that a computer with another drive letter finds them in the same cloud folder. Where the project isn't there, the order says so, and *Choose File…* points it at the right one.

## In the chat

The agent lists, reads, creates and changes orders, notes which file ran and opens it again: *Put this down as an order for Muster, 20 pieces, by Christmas Eve* or *Make the coasters for Sommer again*. Short requests are answered right here on your computer, without the agent and its quota:

- *Which orders are open?*, *which orders are not paid yet?*, *what is overdue?*
- *That ran*, while Promptline asks about a file, and then [how it came out](results.md#in-the-chat).

The list that answers names your customers, so only the window shows it: the file of the project keeps how many orders there were, and an agent that reads the chat later sees the same. The agent deletes an order only once you agreed in a window.

How to reach a customer goes to the agent only where your request needs it, such as a letter to them. Everywhere else, the tools only say that there is contact data. [Security design](security.md#the-customers-of-your-orders) says where all of it lies.
